import { cookies, headers } from "next/headers";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const DEMO_COOKIE_NAME = "catalystops_demo_sid";

export interface WorkspaceSession {
  mode: "supabase" | "demo";
  userId: string;
  email: string | null;
  fullName: string;
  isDemoUser: boolean;
}

export async function getWorkspaceSession(): Promise<WorkspaceSession | null> {
  const cookieStore = await cookies();
  const headerStore = await headers();
  const demoSid =
    cookieStore.get(DEMO_COOKIE_NAME)?.value ||
    headerStore.get("x-catalyst-demo-sid") ||
    null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("full_name, is_demo_user")
          .eq("id", user.id)
          .maybeSingle();

        return {
          mode: "supabase",
          userId: user.id,
          email: user.email ?? null,
          fullName:
            profile?.full_name ||
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split("@")[0] ||
            "Workspace User",
          isDemoUser: Boolean(profile?.is_demo_user || user.is_anonymous),
        };
      }
    } catch {
      // Fall through to demo cookie check
    }

    if (demoSid) {
      return {
        mode: "demo",
        userId: demoSid,
        email: "recruiter-demo@catalystops.local",
        fullName: "Recruiter Demo Workspace",
        isDemoUser: true,
      };
    }

    return null;
  }

  return {
    mode: "demo",
    userId: demoSid || "default-demo-workspace",
    email: "recruiter-demo@catalystops.local",
    fullName: "Bhuvana Sri Chikoti (Demo)",
    isDemoUser: true,
  };
}
