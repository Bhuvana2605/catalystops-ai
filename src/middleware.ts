import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";

const PUBLIC_PATHS = ["/login", "/signup", "/api/health", "/api/auth/demo"];
export const DEMO_COOKIE_NAME = "catalystops_demo_sid";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon.ico") ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  if (isSupabaseConfigured()) {
    let response = NextResponse.next({
      request: {
        headers: request.headers,
      },
    });

    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll();
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value }) =>
              request.cookies.set(name, value)
            );
            response = NextResponse.next({
              request: { headers: request.headers },
            });
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options)
            );
          },
        },
      }
    );

    const {
      data: { user },
    } = await supabase.auth.getUser();

    const hasDemoCookie = Boolean(request.cookies.get(DEMO_COOKIE_NAME)?.value);

    if (!user && !hasDemoCookie && !pathname.startsWith("/api/")) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = "/login";
      loginUrl.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(loginUrl);
    }

    return response;
  }

  // Local / Recruiter Demo Mode when Supabase env vars are not configured:
  // Assign an isolated session UUID cookie so each browser session has its own sandboxed workspace.
  const existingSid = request.cookies.get(DEMO_COOKIE_NAME)?.value;
  if (!existingSid) {
    const newSid = crypto.randomUUID();
    const requestHeaders = new Headers(request.headers);
    requestHeaders.set("x-catalyst-demo-sid", newSid);
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    });
    response.cookies.set(DEMO_COOKIE_NAME, newSid, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
