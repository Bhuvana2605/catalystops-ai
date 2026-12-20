import type { WorkspaceSession } from "@/lib/auth/session";
import { listEvents } from "@/lib/data/events";
import { listOutreachRecords } from "@/lib/data/outreach";
import { listProjects, listTasks } from "@/lib/data/projects-tasks";
import {
  assertRole,
  getActiveWorkspaceContext,
  getOrCreateDemoStore,
  logActivity,
} from "@/lib/data/store";
import { isGoogleCalendarConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  CalendarEntryRecord,
  EventRecord,
  GoogleCalendarConnectionStatus,
  UnifiedCalendarItem,
} from "@/lib/types";
import { getKolkataDateString } from "@/lib/utils";

export async function listCustomCalendarEntries(
  session: WorkspaceSession
): Promise<CalendarEntryRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    const { data, error } = await supabase
      .from("calendar_entries")
      .select("*")
      .eq("workspace_id", workspace.id)
      .order("start_at", { ascending: true });
    if (error) throw error;
    return (data ?? []) as CalendarEntryRecord[];
  }
  return [...getOrCreateDemoStore(session).calendarEntries];
}

export async function createCustomCalendarEntry(
  session: WorkspaceSession,
  input: Omit<CalendarEntryRecord, "id" | "created_at" | "data_classification">
): Promise<CalendarEntryRecord> {
  const { workspace } = await getActiveWorkspaceContext(session);
  const now = new Date().toISOString();
  const classification = session.isDemoUser ? "Simulated" : "User Provided";

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("calendar_entries")
      .insert({
        workspace_id: workspace.id,
        title: input.title,
        entry_type: input.entry_type,
        start_at: input.start_at,
        end_at: input.end_at ?? null,
        all_day: Boolean(input.all_day),
        related_event_id: input.related_event_id ?? null,
        related_project_id: input.related_project_id ?? null,
        assigned_member_name: input.assigned_member_name ?? null,
        location_or_link: input.location_or_link ?? null,
        description: input.description ?? null,
        created_by: session.userId,
        data_classification: classification,
      })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(session, {
      action_type: "calendar_entry_created",
      entity_type: "calendar_entry",
      entity_id: data.id,
      entity_title: data.title,
      data_classification: classification,
    });
    return data as CalendarEntryRecord;
  }

  const store = getOrCreateDemoStore(session);
  const created: CalendarEntryRecord = {
    ...input,
    id: crypto.randomUUID(),
    workspace_id: workspace.id,
    data_classification: classification,
    created_at: now,
  };
  store.calendarEntries.push(created);
  await logActivity(session, {
    action_type: "calendar_entry_created",
    entity_type: "calendar_entry",
    entity_id: created.id,
    entity_title: created.title,
    data_classification: classification,
  });
  return created;
}

export async function updateCustomCalendarEntry(
  session: WorkspaceSession,
  id: string,
  patch: Partial<CalendarEntryRecord>
): Promise<CalendarEntryRecord> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("calendar_entries")
      .update({
        title: patch.title,
        entry_type: patch.entry_type,
        start_at: patch.start_at,
        end_at: patch.end_at,
        all_day: patch.all_day,
        related_event_id: patch.related_event_id,
        related_project_id: patch.related_project_id,
        assigned_member_name: patch.assigned_member_name,
        location_or_link: patch.location_or_link,
        description: patch.description,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    return data as CalendarEntryRecord;
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.calendarEntries.findIndex((c) => c.id === id);
  if (idx === -1) throw new Error("Calendar entry not found.");
  store.calendarEntries[idx] = { ...store.calendarEntries[idx], ...patch, id };
  return store.calendarEntries[idx];
}

export async function deleteCustomCalendarEntry(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: row } = await supabase
      .from("calendar_entries")
      .select("created_by")
      .eq("id", id)
      .maybeSingle();
    if (row && row.created_by !== session.userId) {
      assertRole(role, ["Admin", "Project Lead"], "delete custom calendar entries created by others");
    }
    await supabase.from("calendar_entries").delete().eq("id", id);
    return;
  }

  const store = getOrCreateDemoStore(session);
  store.calendarEntries = store.calendarEntries.filter((c) => c.id !== id);
}

export async function getGoogleCalendarStatus(
  session: WorkspaceSession
): Promise<GoogleCalendarConnectionStatus> {
  const configured = isGoogleCalendarConfigured();
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("calendar_connections")
      .select("*")
      .eq("user_id", session.userId)
      .eq("provider", "google")
      .maybeSingle();
    if (!data) {
      return {
        configured,
        connected: false,
        account_email: null,
        selected_calendar_id: null,
        selected_calendar_name: null,
        last_synced_at: null,
        sync_status: configured ? "Not connected" : "OAuth Credentials Not Configured",
      };
    }
    return {
      configured,
      connected: true,
      account_email: data.account_email,
      selected_calendar_id: data.selected_calendar_id,
      selected_calendar_name: data.selected_calendar_name,
      last_synced_at: data.last_synced_at,
      sync_status: data.sync_status,
    };
  }

  const g = getOrCreateDemoStore(session).googleConnection;
  return {
    configured,
    connected: g.connected,
    account_email: g.account_email,
    selected_calendar_id: g.selected_calendar_id,
    selected_calendar_name: g.selected_calendar_name,
    last_synced_at: g.last_synced_at,
    sync_status: g.connected
      ? "Connected"
      : configured
      ? "Not connected"
      : "OAuth Credentials Not Configured",
  };
}

export async function getUnifiedCalendarData(session: WorkspaceSession): Promise<{
  items: UnifiedCalendarItem[];
  undatedHistoricalEvents: EventRecord[];
  googleStatus: GoogleCalendarConnectionStatus;
}> {
  const [events, projects, tasks, outreach, customEntries, googleStatus] =
    await Promise.all([
      listEvents(session),
      listProjects(session),
      listTasks(session),
      listOutreachRecords(session),
      listCustomCalendarEntries(session),
      getGoogleCalendarStatus(session),
    ]);

  let exportedMap: Record<string, string> = {};
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: conn } = await supabase
      .from("calendar_connections")
      .select("id")
      .eq("user_id", session.userId)
      .eq("provider", "google")
      .maybeSingle();
    if (conn) {
      const { data: links } = await supabase
        .from("calendar_external_links")
        .select("source_kind, source_id, external_event_id")
        .eq("connection_id", conn.id);
      for (const l of (links ?? []) as Array<{
        source_kind: string;
        source_id: string;
        external_event_id: string;
      }>) {
        exportedMap[`${l.source_kind}:${l.source_id}`] = l.external_event_id;
      }
    }
  } else {
    exportedMap = getOrCreateDemoStore(session).googleConnection.exported_links;
  }

  const items: UnifiedCalendarItem[] = [];
  const undatedHistoricalEvents: EventRecord[] = [];

  // 1. Events (only place dated events on calendar; never invent dates for undated historical events)
  for (const ev of events) {
    if (ev.is_community_folder) continue;
    const rawDate = ev.start_at || ev.event_date;
    if (!rawDate) {
      undatedHistoricalEvents.push(ev);
      continue;
    }
    const dateStr = rawDate.length === 10 ? rawDate : getKolkataDateString(new Date(rawDate));
    const isHistorical =
      ev.data_classification === "Public Verified" || ev.status === "Completed";
    items.push({
      id: `evt-${ev.id}`,
      source_kind: "event",
      source_id: ev.id,
      title: ev.title,
      entry_type: isHistorical ? "Historical Event" : "Upcoming Event",
      date: dateStr,
      start_at: ev.start_at || `${dateStr}T09:00:00+05:30`,
      end_at: ev.end_at || null,
      all_day: !ev.start_at,
      related_event_id: ev.id,
      related_project_id: ev.related_project_id,
      assigned_member_name: null,
      status_label: ev.status,
      location_or_link: ev.venue,
      description: ev.description,
      editable: false,
      link_href: `/events/${ev.id}`,
      exported_google_event_id: exportedMap[`event:${ev.id}`] ?? null,
    });
  }

  // 2. Project registration open/close windows
  for (const proj of projects) {
    if (proj.registration_open_at) {
      const dateStr = getKolkataDateString(new Date(proj.registration_open_at));
      items.push({
        id: `reg-open-${proj.id}`,
        source_kind: "project_registration",
        source_id: proj.id,
        title: `Registration Opens: ${proj.name}`,
        entry_type: "Registration Window",
        date: dateStr,
        start_at: proj.registration_open_at,
        end_at: null,
        all_day: false,
        related_event_id: proj.related_event_id,
        related_project_id: proj.id,
        assigned_member_name: proj.lead_name,
        status_label: proj.status,
        location_or_link: null,
        description: proj.description,
        editable: false,
        link_href: "/tasks",
        exported_google_event_id: null,
      });
    }
    if (proj.registration_close_at) {
      const dateStr = getKolkataDateString(new Date(proj.registration_close_at));
      items.push({
        id: `reg-close-${proj.id}`,
        source_kind: "project_registration",
        source_id: proj.id,
        title: `Registration Closes: ${proj.name}`,
        entry_type: "Registration Window",
        date: dateStr,
        start_at: proj.registration_close_at,
        end_at: null,
        all_day: false,
        related_event_id: proj.related_event_id,
        related_project_id: proj.id,
        assigned_member_name: proj.lead_name,
        status_label: proj.status,
        location_or_link: null,
        description: proj.description,
        editable: false,
        link_href: "/tasks",
        exported_google_event_id: null,
      });
    }
  }

  // 3. Task deadlines (linked live; never duplicated as separate editable entries)
  for (const t of tasks) {
    if (!t.due_date || t.status === "Not Applicable") continue;
    items.push({
      id: `task-${t.id}`,
      source_kind: "task",
      source_id: t.id,
      title: t.title,
      entry_type: "Task Deadline",
      date: t.due_date,
      start_at: `${t.due_date}T17:00:00+05:30`,
      end_at: null,
      all_day: true,
      related_event_id: t.related_event_id,
      related_project_id: t.project_id,
      assigned_member_name: t.assigned_responsibility,
      status_label: t.status,
      location_or_link: t.phase,
      description: t.description,
      editable: false,
      link_href: "/tasks",
      exported_google_event_id: exportedMap[`task:${t.id}`] ?? null,
    });
  }

  // 4. Outreach follow-ups
  for (const out of outreach) {
    if (!out.next_follow_up_date || out.status === "Closed" || out.status === "Declined") {
      continue;
    }
    items.push({
      id: `out-${out.id}`,
      source_kind: "outreach_followup",
      source_id: out.id,
      title: `Follow-up: ${out.organisation_name}`,
      entry_type: "Partnership Follow-up",
      date: out.next_follow_up_date,
      start_at: `${out.next_follow_up_date}T11:00:00+05:30`,
      end_at: null,
      all_day: true,
      related_event_id: out.related_event_id,
      related_project_id: out.related_project_id,
      assigned_member_name: out.assigned_sender_name || out.drafted_by_name,
      status_label: out.status,
      location_or_link: out.business_email,
      description: out.outreach_purpose,
      editable: false,
      link_href: "/outreach",
      exported_google_event_id: exportedMap[`outreach_followup:${out.id}`] ?? null,
    });
  }

  // 5. Custom entries & internal meetings
  for (const c of customEntries) {
    const dateStr = getKolkataDateString(new Date(c.start_at));
    items.push({
      id: `cal-${c.id}`,
      source_kind: "calendar_entry",
      source_id: c.id,
      title: c.title,
      entry_type: c.entry_type,
      date: dateStr,
      start_at: c.start_at,
      end_at: c.end_at,
      all_day: c.all_day,
      related_event_id: c.related_event_id,
      related_project_id: c.related_project_id,
      assigned_member_name: c.assigned_member_name,
      status_label: c.entry_type,
      location_or_link: c.location_or_link,
      description: c.description,
      editable: true,
      link_href: "/calendar",
      exported_google_event_id: exportedMap[`calendar_entry:${c.id}`] ?? null,
    });
  }

  items.sort((a, b) => a.date.localeCompare(b.date));
  return { items, undatedHistoricalEvents, googleStatus };
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

function formatIcsDate(dateStr: string): string {
  return dateStr.replace(/-/g, "").slice(0, 8);
}

export function generateIcsCalendar(items: UnifiedCalendarItem[]): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CatalystOps AI//DevCatalyst Operations Calendar//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-CALNAME:CatalystOps Calendar",
    "X-WR-TIMEZONE:Asia/Kolkata",
  ];

  for (const item of items) {
    const dt = formatIcsDate(item.date);
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${item.id}@catalystops.local`);
    lines.push(`DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`);
    lines.push(`DTSTART;VALUE=DATE:${dt}`);
    lines.push(`SUMMARY:${escapeIcsText(`[${item.entry_type}] ${item.title}`)}`);
    if (item.description) {
      lines.push(`DESCRIPTION:${escapeIcsText(item.description)}`);
    }
    if (item.location_or_link) {
      lines.push(`LOCATION:${escapeIcsText(item.location_or_link)}`);
    }
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
