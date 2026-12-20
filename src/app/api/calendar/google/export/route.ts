import { NextRequest, NextResponse } from "next/server";
import { getWorkspaceSession } from "@/lib/auth/session";
import { getUnifiedCalendarData } from "@/lib/data/repository";
import { isGoogleCalendarConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const session = await getWorkspaceSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (!isGoogleCalendarConfigured()) {
    return NextResponse.json(
      {
        error:
          "Google Calendar OAuth is not configured on the server. Use ICS export instead.",
      },
      { status: 503 }
    );
  }

  const body = await request.json().catch(() => null);
  if (!body?.confirmed || !Array.isArray(body?.itemIds) || body.itemIds.length === 0) {
    return NextResponse.json(
      { error: "Explicit confirmation and at least one selected item are required." },
      { status: 400 }
    );
  }

  if (session.mode !== "supabase") {
    return NextResponse.json(
      { error: "Google Calendar API sync requires an authenticated Supabase account." },
      { status: 400 }
    );
  }

  const supabase = await createServerSupabaseClient();
  const { data: conn } = await supabase
    .from("calendar_connections")
    .select("*")
    .eq("user_id", session.userId)
    .eq("provider", "google")
    .maybeSingle();

  if (!conn || !conn.access_token_encrypted) {
    return NextResponse.json(
      { error: "No active Google Calendar connection found." },
      { status: 400 }
    );
  }

  const { items } = await getUnifiedCalendarData(session);
  const selected = items.filter((i) => body.itemIds.includes(i.id));
  const calendarId = conn.selected_calendar_id || "primary";
  let exportedCount = 0;

  for (const item of selected) {
    const payload = {
      summary: `[CatalystOps · ${item.entry_type}] ${item.title}`,
      description: item.description || undefined,
      location: item.location_or_link || undefined,
      start: item.all_day
        ? { date: item.date }
        : { dateTime: item.start_at, timeZone: "Asia/Kolkata" },
      end: item.all_day
        ? { date: item.date }
        : { dateTime: item.end_at || item.start_at, timeZone: "Asia/Kolkata" },
    };

    const existingExternalId = item.exported_google_event_id;
    const endpoint = existingExternalId
      ? `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          calendarId
        )}/events/${encodeURIComponent(existingExternalId)}`
      : `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
          calendarId
        )}/events`;

    const res = await fetch(endpoint, {
      method: existingExternalId ? "PATCH" : "POST",
      headers: {
        Authorization: `Bearer ${conn.access_token_encrypted}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (res.ok) {
      const created = await res.json();
      await supabase.from("calendar_external_links").upsert(
        {
          connection_id: conn.id,
          source_kind: item.source_kind === "project_registration" ? "calendar_entry" : item.source_kind,
          source_id: item.source_id,
          external_calendar_id: calendarId,
          external_event_id: created.id,
          last_exported_at: new Date().toISOString(),
        },
        { onConflict: "connection_id,source_kind,source_id" }
      );
      exportedCount += 1;
    }
  }

  await supabase
    .from("calendar_connections")
    .update({ last_synced_at: new Date().toISOString(), sync_status: "Synced" })
    .eq("id", conn.id);

  return NextResponse.json({ ok: true, exportedCount });
}
