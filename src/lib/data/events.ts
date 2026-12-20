import type { WorkspaceSession } from "@/lib/auth/session";
import {
  assertRole,
  getActiveWorkspaceContext,
  getOrCreateDemoStore,
  logActivity,
} from "@/lib/data/store";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { DataClassification, EventRecord } from "@/lib/types";
import {
  KNOWN_PUBLIC_ATTENDANCE,
  KNOWN_PUBLIC_CATEGORIES,
  KNOWN_PUBLIC_DATES,
} from "@/lib/demo-seed";
import { computeEventVerificationStatus } from "@/lib/utils";

function applyKnownPublicMetadata(ev: EventRecord): EventRecord {
  if (ev.data_classification !== "Public Verified") return ev;
  const knownAttendance = KNOWN_PUBLIC_ATTENDANCE[ev.title];
  const knownDate = KNOWN_PUBLIC_DATES[ev.title];
  const knownCategory = KNOWN_PUBLIC_CATEGORIES[ev.title];

  const hasAttendance =
    ev.actual_attendance !== null && ev.actual_attendance !== undefined;
  const hasDate = Boolean(ev.event_date || ev.start_at);

  const next: EventRecord = {
    ...ev,
    category: knownCategory ?? ev.category,
    event_date: hasDate ? ev.event_date : knownDate?.event_date ?? null,
    start_at: hasDate ? ev.start_at : knownDate?.start_at ?? null,
    end_at: ev.end_at ?? (hasDate ? null : knownDate?.end_at ?? null),
    actual_attendance: hasAttendance
      ? ev.actual_attendance
      : knownAttendance?.value ?? null,
    attendance_display:
      ev.attendance_display ?? (hasAttendance ? null : knownAttendance?.display ?? null),
  };
  next.verification_status = computeEventVerificationStatus(next);
  return next;
}

export async function listEvents(session: WorkspaceSession): Promise<EventRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("events")
      .select("*")
      .order("data_classification", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map((row) => {
      const ev = row as EventRecord;
      return applyKnownPublicMetadata({
        ...ev,
        speaker_info: Array.isArray(ev.speaker_info) ? ev.speaker_info : [],
        associated_collaborators: Array.isArray(ev.associated_collaborators)
          ? ev.associated_collaborators
          : [],
        verification_status:
          ev.verification_status || computeEventVerificationStatus(ev),
      });
    });
  }

  const store = getOrCreateDemoStore(session);
  const publicEvents = store.publicEventsOverride.map(applyKnownPublicMetadata);
  return [...store.events, ...publicEvents];
}

export async function getEventById(
  session: WorkspaceSession,
  id: string
): Promise<EventRecord | null> {
  const all = await listEvents(session);
  return all.find((e) => e.id === id) ?? null;
}

export async function createEvent(
  session: WorkspaceSession,
  input: Partial<EventRecord> & { title: string; category: string }
): Promise<EventRecord> {
  const { workspace } = await getActiveWorkspaceContext(session);
  const classification: DataClassification =
    input.data_classification && input.data_classification !== "Public Verified"
      ? input.data_classification
      : "User Provided";

  const eventDate =
    input.event_date ||
    (input.start_at ? input.start_at.slice(0, 10) : null);

  const verificationStatus = computeEventVerificationStatus({
    ...input,
    event_date: eventDate,
  });

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("events")
      .insert({
        user_id: session.userId,
        workspace_id: workspace.id,
        title: input.title,
        category: input.category,
        description: input.description ?? null,
        event_date: eventDate,
        start_at: input.start_at ?? null,
        end_at: input.end_at ?? null,
        venue: input.venue ?? null,
        event_format: input.event_format ?? null,
        registration_count: input.registration_count ?? null,
        actual_attendance: input.actual_attendance ?? null,
        team_size: input.team_size ?? null,
        speaker_info: input.speaker_info ?? [],
        outcomes: input.outcomes ?? null,
        gallery_url: input.gallery_url ?? null,
        official_event_url: input.official_event_url ?? null,
        status: input.status ?? "Planned",
        associated_collaborators: input.associated_collaborators ?? [],
        related_project_id: input.related_project_id ?? null,
        notes: input.notes ?? null,
        source_url: input.source_url ?? null,
        verification_status: verificationStatus,
        data_classification: classification,
      })
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(session, {
      action_type: "event_created",
      entity_type: "event",
      entity_id: data.id,
      entity_title: data.title,
      data_classification: classification,
    });
    return data as EventRecord;
  }

  const store = getOrCreateDemoStore(session);
  const now = new Date().toISOString();
  const created: EventRecord = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    workspace_id: workspace.id,
    title: input.title,
    category: input.category,
    gallery_tag: null,
    description: input.description ?? null,
    event_date: eventDate,
    start_at: input.start_at ?? null,
    end_at: input.end_at ?? null,
    venue: input.venue ?? null,
    event_format: input.event_format ?? null,
    registration_count: input.registration_count ?? null,
    actual_attendance: input.actual_attendance ?? null,
    team_size: input.team_size ?? null,
    speaker_info: input.speaker_info ?? [],
    outcomes: input.outcomes ?? null,
    gallery_url: input.gallery_url ?? null,
    official_event_url: input.official_event_url ?? null,
    status: input.status ?? "Planned",
    photo_count: input.photo_count ?? 0,
    is_community_folder: false,
    associated_collaborators: input.associated_collaborators ?? [],
    related_project_id: input.related_project_id ?? null,
    notes: input.notes ?? null,
    ai_plan: null,
    source_url: input.source_url ?? null,
    extracted_at: null,
    verification_status: verificationStatus,
    data_classification: classification,
    created_at: now,
    updated_at: now,
  };
  store.events.unshift(created);
  await logActivity(session, {
    action_type: "event_created",
    entity_type: "event",
    entity_id: created.id,
    entity_title: created.title,
    data_classification: classification,
  });
  return created;
}

export async function updateEvent(
  session: WorkspaceSession,
  id: string,
  patch: Partial<EventRecord>
): Promise<EventRecord> {
  const { role } = await getActiveWorkspaceContext(session);
  const existing = await getEventById(session, id);
  if (!existing) throw new Error("Event not found.");

  // Historical / Public Verified records can only be updated by an Admin
  if (existing.data_classification === "Public Verified") {
    assertRole(role, ["Admin"], "edit historical event records");
  } else {
    assertRole(role, ["Admin", "Project Lead"], "update event details");
  }

  const merged: EventRecord = {
    ...existing,
    ...patch,
    id: existing.id,
    data_classification: existing.data_classification,
    event_date:
      patch.event_date !== undefined
        ? patch.event_date
        : patch.start_at !== undefined
        ? patch.start_at
          ? patch.start_at.slice(0, 10)
          : null
        : existing.event_date,
    updated_at: new Date().toISOString(),
  };
  merged.verification_status =
    patch.verification_status ?? computeEventVerificationStatus(merged);

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("events")
      .update({
        title: merged.title,
        category: merged.category,
        description: merged.description,
        event_date: merged.event_date,
        start_at: merged.start_at,
        end_at: merged.end_at,
        venue: merged.venue,
        event_format: merged.event_format,
        registration_count: merged.registration_count,
        actual_attendance: merged.actual_attendance,
        team_size: merged.team_size,
        speaker_info: merged.speaker_info,
        outcomes: merged.outcomes,
        gallery_url: merged.gallery_url,
        official_event_url: merged.official_event_url,
        status: merged.status,
        associated_collaborators: merged.associated_collaborators,
        related_project_id: merged.related_project_id,
        notes: merged.notes,
        ai_plan: merged.ai_plan,
        source_url: merged.source_url,
        verification_status: merged.verification_status,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw error;
    await logActivity(session, {
      action_type: "event_updated",
      entity_type: "event",
      entity_id: id,
      entity_title: data.title,
      data_classification: existing.data_classification,
    });
    return data as EventRecord;
  }

  const store = getOrCreateDemoStore(session);
  if (existing.data_classification === "Public Verified") {
    const idx = store.publicEventsOverride.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error("Event not found.");
    store.publicEventsOverride[idx] = merged;
  } else {
    const idx = store.events.findIndex((e) => e.id === id);
    if (idx === -1) throw new Error("Event not found.");
    store.events[idx] = merged;
  }

  await logActivity(session, {
    action_type: "event_updated",
    entity_type: "event",
    entity_id: id,
    entity_title: merged.title,
    data_classification: existing.data_classification,
  });
  return merged;
}

export async function deleteEvent(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const { role } = await getActiveWorkspaceContext(session);
  assertRole(role, ["Admin"], "delete events");
  const existing = await getEventById(session, id);
  if (!existing) throw new Error("Event not found.");
  if (existing.data_classification === "Public Verified") {
    throw new Error("Public Verified event records cannot be deleted.");
  }

  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { error } = await supabase.from("events").delete().eq("id", id);
    if (error) throw error;
  } else {
    const store = getOrCreateDemoStore(session);
    store.events = store.events.filter((e) => e.id !== id);
  }

  await logActivity(session, {
    action_type: "event_deleted",
    entity_type: "event",
    entity_id: id,
    entity_title: existing.title,
    data_classification: existing.data_classification,
  });
}
