import { NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getOrCreateDemoStore } from "@/lib/data/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST() {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase
      .from("calendar_connections")
      .delete()
      .eq("user_id", session.userId)
      .eq("provider", "google");
  } else {
    const store = getOrCreateDemoStore(session);
    store.googleConnection = {
      connected: false,
      account_email: null,
      selected_calendar_id: null,
      selected_calendar_name: null,
      last_synced_at: null,
      exported_links: {},
    };
  }

  return NextResponse.json({ ok: true });
}
