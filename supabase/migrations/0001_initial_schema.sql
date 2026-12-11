-- SME Utility Guardian — initial schema
-- Run in the Supabase SQL editor or with `supabase db push`.
-- Column names mirror the TypeScript model in src/lib/types.ts (snake_case).
-- Every table is protected by Row Level Security: a user can only reach rows
-- belonging to a business they own.

create extension if not exists "pgcrypto";

-- ── Users (profile linked to auth.users) ─────────────────────
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ── Businesses ───────────────────────────────────────────────
create table if not exists public.businesses (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 100),
  category text not null,
  address text not null,
  city text not null,
  province text not null,
  owner_name text not null,
  email text not null,
  phone text not null,
  electricity_meter text,
  water_account text,
  hourly_revenue numeric(12,2) not null default 0 check (hourly_revenue >= 0),
  trading_hours text not null default '',
  preferences jsonb not null default '{}'::jsonb,
  ai_insight jsonb,
  created_at timestamptz not null default now()
);
create index if not exists businesses_owner_idx on public.businesses (owner_id);

-- Helper used by RLS policies on child tables.
create or replace function public.owns_business(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.businesses where id = b and owner_id = auth.uid());
$$;

-- ── Utility accounts ────────────────────────────────────────
create table if not exists public.utility_accounts (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  utility_type text not null check (utility_type in ('electricity','water','sanitation','rates','other')),
  account_number text not null,
  label text,
  provider text,
  created_at timestamptz not null default now(),
  unique (business_id, utility_type, account_number)
);

-- ── Prepaid electricity meters ──────────────────────────────
create table if not exists public.electricity_meters (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  meter_number text not null check (meter_number ~ '^[A-Za-z0-9-]{6,24}$'),
  label text not null,
  provider text not null default '',
  validation text not null default 'unverified' check (validation in ('unverified','valid','invalid')),
  validation_mode text check (validation_mode in ('live','simulation')),
  support_info text,
  last_validated_at timestamptz,
  created_at timestamptz not null default now(),
  unique (business_id, meter_number)
);

-- ── Utility bills ───────────────────────────────────────────
create table if not exists public.utility_bills (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  utility_type text not null check (utility_type in ('electricity','water','sanitation','rates','other')),
  provider text not null default '',
  account_number text not null,
  period_start date not null,
  period_end date not null,
  amount numeric(12,2) not null check (amount > 0),
  due_date date not null,
  status text not null check (status in ('paid','unpaid','overdue','pending_verification')),
  notes text check (char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (period_end >= period_start)
);
create index if not exists utility_bills_due_idx on public.utility_bills (business_id, due_date);

-- ── Electricity transactions ────────────────────────────────
create table if not exists public.electricity_transactions (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  meter_number text not null,
  amount numeric(10,2) not null check (amount between 20 and 5000),
  status text not null check (status in ('pending_confirmation','processing','successful','failed','cancelled')),
  mode text not null check (mode in ('live','simulation')),
  provider_reference text,       -- only from a live provider response
  simulation_reference text,     -- SIM- prefixed, never a real token
  estimated_units_kwh numeric(10,1),
  failure_reason text,
  source text not null default 'owner' check (source in ('owner','guardian_ai','demo_seed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A simulated transaction can never carry a provider reference.
  check (mode = 'live' or provider_reference is null)
);
create index if not exists electricity_tx_idx on public.electricity_transactions (business_id, created_at desc);

-- ── Infrastructure incidents ────────────────────────────────
create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  type text not null check (type in ('electricity_outage','water_interruption','pothole','damaged_infrastructure','sewer','other')),
  title text not null check (char_length(title) between 3 and 120),
  location text not null,
  occurred_at timestamptz not null,
  description text not null check (char_length(description) <= 2000),
  severity text not null check (severity in ('low','medium','high','critical')),
  duration_hours numeric(8,2) not null default 0 check (duration_hours >= 0),
  affected_activities text[] not null default '{}',
  photo_url text,                -- compressed data URL or storage URL
  status text not null check (status in ('draft','pending_submission','submitted','acknowledged','resolved')),
  municipal_reference text,
  reference_source text check (reference_source in ('owner_supplied','verified_integration')),
  complaint_report jsonb,
  ai_recommendations text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  resolved_at timestamptz,
  check (municipal_reference is null or reference_source is not null)
);
create index if not exists incidents_idx on public.incidents (business_id, occurred_at desc);

-- ── Financial impact records ────────────────────────────────
create table if not exists public.impact_records (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  incident_id uuid references public.incidents (id) on delete set null,
  disruption_type text not null,
  duration_hours numeric(8,2) not null check (duration_hours >= 0),
  hourly_revenue numeric(12,2) not null default 0 check (hourly_revenue >= 0),
  missed_sales numeric(12,2) not null default 0 check (missed_sales >= 0),
  missed_sales_overlap boolean not null default true,
  damaged_stock numeric(12,2) not null default 0 check (damaged_stock >= 0),
  additional_expenses numeric(12,2) not null default 0 check (additional_expenses >= 0),
  other_losses numeric(12,2) not null default 0 check (other_losses >= 0),
  revenue_loss numeric(12,2) not null,
  total_impact numeric(12,2) not null,
  notes text,
  created_at timestamptz not null default now()
);

-- ── Notifications ───────────────────────────────────────────
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  source_key text not null,
  kind text not null,
  severity text not null,
  title text not null,
  message text not null,
  href text not null,
  read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (business_id, source_key)
);

-- ── AI conversation history ─────────────────────────────────
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  role text not null check (role in ('user','assistant')),
  content text not null,
  mode text check (mode in ('grok','simulation')),
  model text,
  proposals jsonb,
  tool_trace jsonb,
  error boolean,
  created_at timestamptz not null default now()
);

-- ── Activity logs (incident timeline / audit) ───────────────
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  entity_type text not null,
  entity_id text not null,
  incident_id uuid references public.incidents (id) on delete cascade,
  action text not null,
  description text not null,
  actor text not null check (actor in ('owner','guardian_ai','system')),
  created_at timestamptz not null default now()
);

-- ── Row Level Security ──────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.businesses enable row level security;

drop policy if exists "own profile" on public.profiles;
create policy "own profile" on public.profiles
  for all using (id = auth.uid()) with check (id = auth.uid());

drop policy if exists "own businesses" on public.businesses;
create policy "own businesses" on public.businesses
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

do $$
declare t text;
begin
  foreach t in array array['utility_accounts','electricity_meters','utility_bills','electricity_transactions',
                           'incidents','impact_records','notifications','ai_messages','activity_logs']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "business members" on public.%I', t);
    execute format(
      'create policy "business members" on public.%I for all using (public.owns_business(business_id)) with check (public.owns_business(business_id))',
      t);
  end loop;
end $$;
