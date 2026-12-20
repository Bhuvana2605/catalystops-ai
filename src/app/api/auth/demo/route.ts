import { NextResponse } from "next/server";
import { DEMO_COOKIE_NAME } from "@/lib/auth/session";
import { ensureSupabaseDemoSeeded } from "@/lib/data/repository";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST() {
  const demoSid = crypto.randomUUID();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.auth.signInAnonymously({
        options: {
          data: {
            full_name: "Recruiter Demo Workspace",
            is_demo_user: true,
          },
        },
      });

      if (!error && data.user) {
        await ensureSupabaseDemoSeeded(data.user.id);
        return NextResponse.json({
          ok: true,
          mode: "supabase-anonymous-demo",
          userId: data.user.id,
        });
      }
    } catch {
      // Fallback to cookie-isolated demo store if anonymous auth is disabled on Supabase project
    }
  }

  const response = NextResponse.json({
    ok: true,
    mode: "isolated-demo",
    userId: demoSid,
  });

  response.cookies.set(DEMO_COOKIE_NAME, demoSid, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });

  return response;
}
