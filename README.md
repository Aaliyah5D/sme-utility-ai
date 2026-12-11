# SME Utility Guardian — Grok AI Agent

> **Your business. Your utilities. Your peace of mind.**

SME Utility Guardian is an AI operations assistant for South African small businesses. It keeps prepaid electricity, municipal bills, service disruptions, estimated financial losses and municipal complaints in one place. A Grok-powered agent works over the business's own records and answers questions or prepares actions.

![Dashboard](docs/screenshots/02-dashboard.jpg)

---

## The problem

Spaza shops, salons, restaurants and other small businesses lose real money to load-shedding, unplanned outages, water interruptions and failing municipal infrastructure. The paperwork that follows is scattered: prepaid token slips, PDF bills, WhatsApp photos of potholes, call-centre reference numbers on scraps of paper. Owners rarely know how much a disruption actually cost them, which bills are overdue, or which complaints the municipality never resolved.

## The solution

One workspace with an AI agent that can see the business's real records:

- **Guardian AI** answers questions like *"Which of my bills are overdue?"* or *"Calculate my losses from yesterday's outage"* using tool calls over the business's data. It never guesses.
- Anything that changes data (an electricity purchase, a new incident, a bill, a saved loss estimate) comes back as a **proposal card the owner must confirm**.
- A **deterministic impact engine** turns an outage into a clearly labelled *estimate*, without double-counting.
- **Grok-drafted complaint reports** are ready to copy or download. They are clearly marked *prepared, not submitted*.

## Features

| Area | What it does |
|---|---|
| **Dashboard** | Six computed stats (electricity spend, outstanding bills, upcoming deadlines, active incidents, estimated losses, unresolved complaints), operational status, spend and billing charts with table view, reminders, recent incidents, recommendations, five quick actions |
| **Guardian AI** | Grok agent with read tools and confirm-first action tools; suggested prompts; follow-ups; tool-step trace; rules-engine fallback when Grok is unavailable |
| **Electricity** | Meter management and validation, purchase flow with explicit confirmation, statuses `pending_confirmation / processing / successful / failed / cancelled`, SIMcloud adapter, clearly labelled **SIMULATION MODE** |
| **Utility bills** | Add, edit and delete bills; filter, sort, search; status `paid / unpaid / overdue / pending verification` (overdue is derived from the due date); outstanding total; reminders. No payment processing, so there are no fake payments |
| **Incident reporting** | Form with validated photo upload (JPG/PNG/WebP, 5 MB, magic-byte check, EXIF/GPS stripped by re-encoding); status flow `draft → pending submission → submitted → acknowledged → resolved`; Grok complaint report; copy/download; follow-up drafts |
| **Business impact** | Deterministic calculator (revenue loss vs. missed sales overlap handling, stock, extra expenses); charts; downloadable report; save against an incident |
| **Incident history** | Search, filters, timeline |
| **Recommendations** | Prioritised and grounded in recorded data (each shows its basis), plus an optional Grok weekly briefing |
| **Notifications** | Derived from bills, incidents and purchases; read/unread |
| **Settings** | Business profile, account, notification preferences, integration status (`connected / not configured / simulation / error`) with a Grok connection test, demo status and reset |
| **Demo mode** | One click loads *Khanyisa Corner Store* (fictional spaza shop, Johannesburg, Gauteng) with meters, bills, purchases, incidents and impact records. Reset any time |

<p>
<img src="docs/screenshots/04-guardian-chat.jpg" width="49%" alt="Guardian AI chat">
<img src="docs/screenshots/06-impact.jpg" width="49%" alt="Business impact calculator">
</p>
<p>
<img src="docs/screenshots/03-electricity.jpg" width="49%" alt="Electricity">
<img src="docs/screenshots/05-incident-detail.jpg" width="49%" alt="Incident detail with prepared complaint">
</p>
<p align="center"><img src="docs/screenshots/07-mobile-dashboard.jpg" width="260" alt="Mobile dashboard"></p>

## Technology stack

- **Next.js 16** (App Router, Turbopack, `proxy.ts` route protection), **React 19**, **TypeScript**
- **Tailwind CSS v4** with shadcn-style components (built in-repo), **Lucide** icons
- **Next.js API routes** for every server action and integration
- **Supabase** (Postgres, Auth, Row Level Security), with a local or demo fallback
- **Grok / xAI API** (OpenAI-compatible chat completions with tool calling), server-side only
- **Recharts**, **Zod**, **sonner** toasts, **react-markdown**
- Deployable on **Vercel**

## Architecture

```
Browser (React)                                  Server (Next.js API routes)
─────────────────                                ───────────────────────────
GuardianProvider store ──── snapshot ──────────► /api/guardian ──► Grok (tool loop, ≤6 steps)
 • demo/local → localStorage   (no email,         │   read tools run server-side
 • supabase  → write-through    phone, photos)    │   propose_* tools → Proposal cards
                                                  └─► rules-engine fallback (no key / error)
Proposal card ── owner confirms ──────────────► /api/electricity/purchase  (confirmed: true required)
                                                /api/electricity/validate ──► SIMcloud adapter / simulation
Incident detail ───────────────────────────────► /api/report ──► Grok complaint draft / template
Recommendations ───────────────────────────────► /api/recommendations ──► Grok briefing
Settings ──────────────────────────────────────► /api/integrations/status | /test
proxy.ts: protects app routes (demo cookie, local workspace, or Supabase session)
```

Key design points:

- **Keys never reach the browser.** `XAI_API_KEY` and `SIMCLOUD_*` are read only in `server-only` modules (`src/lib/integrations/*`).
- **Grounded agent.** The system prompt (`src/lib/ai/system-prompt.ts`) applies the guardrails: no invented municipal information, references or confirmations; no payments without authorisation; estimates are always labelled as estimates. Tools (`src/lib/ai/tools.ts`) validate arguments with Zod.
- **Data minimisation (POPIA).** The snapshot sent to Grok leaves out the owner's email, phone and photos (`src/lib/ai/snapshot.ts`).
- **Deterministic maths.** Loss estimates, stats, overdue status and recommendations come from pure functions in `src/lib/engine/`, never from the model.
- **Simulated vs. verified.** Simulated purchases use `SIM-` references, are labelled everywhere, and cannot carry a provider reference (enforced by a database check constraint). Municipal reference numbers typed by the owner show as *"Supplied by you · not verified"*.
- **Hardening.** Zod validation on every route, 400 KB body limit, in-memory rate limiting (20 req/min on the agent), image validation, security headers (`X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`).

```
src/
  app/            pages: (auth) sign-in/register, onboarding, (app) dashboard…settings, api/*
  components/     ui primitives, layout, charts, forms, photo upload
  lib/
    ai/           system prompt, tools, Grok agent loop, fallback agent, snapshot
    engine/       impact calculator, derived stats, recommendations, notifications
    integrations/ grok.ts, simcloud.ts (server-only)
    store/        React store + localStorage / Supabase persistence
    demo/         demo seed data
supabase/migrations/0001_initial_schema.sql
```

## Installation

Requires Node.js 20.9+ (Node 22 recommended).

```bash
git clone https://github.com/Aaliyah5D/sme-utility-ai.git
```

```bash
cd sme-utility-ai
```

```bash
npm install
```

## Environment setup

```bash
cp .env.example .env.local
```

| Variable | Required | Purpose |
|---|---|---|
| `XAI_API_KEY` | optional | Enables Grok. Without it Guardian AI uses its rules engine (labelled *Simulation · rules engine*) |
| `XAI_MODEL` | optional | Grok model id (default `grok-4`) |
| `XAI_BASE_URL` | optional | Defaults to `https://api.x.ai/v1` |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | optional | Enables real accounts and cloud persistence |
| `SUPABASE_SERVICE_ROLE_KEY` | optional | Not used by the app at runtime; reserved for admin scripts. Never expose it |
| `SIMCLOUD_API_KEY` / `SIMCLOUD_BASE_URL` | optional | Enables live meter validation and purchases. Without them purchases are simulated |

`.env*` files are git-ignored (except `.env.example`). Never commit real values.

## Grok configuration

1. Create an API key in the xAI console and set `XAI_API_KEY`.
2. Check which models your key can use:
   ```bash
   curl -s https://api.x.ai/v1/models -H "Authorization: Bearer $XAI_API_KEY"
   ```
   Set `XAI_MODEL` to one of the returned ids. xAI renames and retires models often, so check the [models page](https://docs.x.ai/docs/models) rather than relying on the default.
3. Restart the server, then open **Settings → Integrations → Test connection**.

The app calls `POST {XAI_BASE_URL}/chat/completions` with tool definitions. If Grok fails (bad key, wrong model, rate limit), the chat shows the reason and answers through the rules engine instead, so the app keeps working.

## Supabase configuration

1. Create a Supabase project and copy the project URL and anon key into `.env.local`.
2. In the SQL editor, run `supabase/migrations/0001_initial_schema.sql`. Alternatively, with the CLI: `supabase db push`. The migration is idempotent. It creates profiles (auto-created on sign-up), businesses, utility accounts, meters, bills, electricity transactions, incidents, impact records, notifications, AI messages and activity logs, with **RLS enabled on every table**. Each user can only see rows belonging to businesses they own.
3. In **Authentication → URL configuration**, add your site URL (e.g. `http://localhost:3000` and your Vercel domain).
4. Register in the app, then complete onboarding.

Incident photos are stored as compressed, metadata-stripped data URLs in the `incidents.photo_url` column. Moving them to Supabase Storage is on the roadmap.

The migration has been applied to a clean PostgreSQL instance with a stubbed `auth` schema. It ran twice without error, sign-up created profiles, a second user could neither read nor insert into the first user's data, and a simulated transaction carrying a provider reference was rejected.

## SIMcloud integration

`src/lib/integrations/simcloud.ts` is the only place that talks to SIMcloud. With `SIMCLOUD_API_KEY` and `SIMCLOUD_BASE_URL` set, it calls:

| Purpose | Adapter endpoint |
|---|---|
| Validate meter | `GET /meters/{meter}/validate` |
| Purchase | `POST /electricity/purchases` |
| Purchase status | `GET /electricity/purchases/{ref}` |

**These paths are integration points and are not yet confirmed.** Check them, and the request and response field mapping, against SIMcloud's official API specification before going live. Without credentials everything runs in **SIMULATION MODE**:

- Meters ending in `FAIL` or `INVALID` are unsupported. All-digit meters must have 11 or 13 digits.
- Results use `SIM-` references and an illustrative R3.42/kWh. No token or provider reference is ever generated.
- The UI labels every simulated transaction, so it never shows as a real purchase.

A purchase always needs a second, explicit confirmation. The API rejects any request without `confirmed: true`.

## Running locally

```bash
npm run dev
```

Open http://localhost:3000. Other scripts:

```bash
npm run build
```

```bash
npm run lint
```

```bash
npx tsc --noEmit
```

## Demo mode

Click **Enter demo mode** on the landing page (or the demo card on the sign-in screen). No account or keys are needed. This loads **Khanyisa Corner Store** (spaza shop, Orlando East, Johannesburg, Gauteng; meter `DEMO-METER-001`, water account `DEMO-WATER-001`). All of it is fictional:

- 8 bills (one electricity bill 5 days overdue, water due in 6 days, one pending verification)
- 17 simulated electricity purchases across two meters
- 6 incidents: yesterday's 9.5-hour transformer outage, a water interruption, a pothole with a sample photo, resolved outages and a sewer leak
- Saved impact estimates and an activity log

Try asking Guardian AI: *"Which of my bills are overdue?"*, *"Buy R500 electricity"*, *"Calculate my losses from yesterday's outage"*, *"Report a pothole outside my shop"*, *"Show my unresolved complaints"*.

Demo data stays in your browser's localStorage. **Reset demo data** (banner, sidebar or Settings) restores it.

Without Supabase, **Register** creates a *local workspace* stored only in your browser.

## Deployment on Vercel

1. Push the repository to GitHub (already done for this repo).
2. In Vercel, choose **Add New → Project** and import `Aaliyah5D/sme-utility-ai`. The framework preset is detected as Next.js; keep the defaults (`npm run build`).
3. Under **Settings → Environment Variables**, add the variables you use (`XAI_API_KEY`, `XAI_MODEL`, Supabase, SIMcloud). Keep `XAI_*` and `SIMCLOUD_*` unprefixed so they stay server-side.
4. Deploy. If you use Supabase, add the Vercel domain to Supabase's auth redirect URLs.

Or from the CLI:

```bash
npx vercel --prod
```

The app works on Vercel with no variables at all: demo mode plus rules-engine AI.

## Known limitations

- **No municipal submission.** Complaints are prepared for the owner to submit through the municipality's own channels. Municipal APIs show as *not configured*.
- **SIMcloud endpoint paths are assumptions** until checked against the official spec (see above).
- **Rate limiting is in-memory**, so it applies per server instance. Use Redis or Upstash for multi-instance production.
- **No email or SMS delivery.** Notifications appear in the app only; the preferences are stored for later.
- **Local workspace and demo data live in one browser** and are not synced across devices.
- **Photos are stored inline** (data URLs) rather than in object storage.
- Loss figures are estimates calculated from owner-supplied inputs. They are not verified financial records.

## Roadmap

- Supabase Storage for incident photos, and signed URLs
- Live SIMcloud certification, token delivery and receipt storage
- Email, SMS and WhatsApp reminders (opt-in, POPIA-compliant)
- Municipal integrations (e.g. City of Johannesburg / Eskom outage feeds) where official APIs exist
- Load-shedding schedule awareness and generator/inverter cost tracking
- Bill PDF upload with Grok-assisted extraction (owner-verified)
- Multi-user businesses (staff roles) and multi-branch support
- isiZulu, isiXhosa, Sesotho and Afrikaans interface

## Privacy (POPIA)

Only the information needed to run the service is collected. Registration asks for explicit consent, and contact details are never sent to the AI. Photos have location metadata stripped. Each business's data is isolated by RLS. Owners can reset or delete local data at any time.

---

*Demo content is fictional. Simulated transactions are not real purchases. Estimated losses are not confirmed losses.*
