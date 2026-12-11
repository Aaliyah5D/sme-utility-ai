import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const APP_ROUTES = [
  "/dashboard",
  "/guardian",
  "/electricity",
  "/bills",
  "/incidents",
  "/impact",
  "/history",
  "/recommendations",
  "/notifications",
  "/settings",
];

/**
 * Optimistic route protection:
 *  - Demo / local workspaces are entered explicitly (sug_mode cookie). Their
 *    data lives only in the visitor's own browser.
 *  - Supabase accounts need a valid Supabase session; database access is
 *    additionally enforced by Row Level Security.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApp = APP_ROUTES.some((r) => pathname === r || pathname.startsWith(`${r}/`));
  const isOnboarding = pathname.startsWith("/onboarding");
  if (!isApp && !isOnboarding) return NextResponse.next();

  const mode = request.cookies.get("sug_mode")?.value;
  if (mode === "demo" && isApp) return NextResponse.next();
  if (mode === "local") return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    let response = NextResponse.next({ request });
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    if (data.user) return response;
  }

  const signIn = request.nextUrl.clone();
  signIn.pathname = "/sign-in";
  signIn.search = `?next=${encodeURIComponent(pathname)}`;
  return NextResponse.redirect(signIn);
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|demo/|.*\\.(?:png|jpg|jpeg|svg|webp)$).*)"],
};
