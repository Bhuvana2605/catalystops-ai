import { createSimulatedDemoWorkspace, getPublicSeedData } from "@/lib/demo-seed";
import type { WorkspaceSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  ActivityLogRecord,
  AIConversation,
  AIMessage,
  CommunicationRecord,
  DashboardMetrics,
  DataClassification,
  KnowledgeRecord,
  KnowledgeSourceRecord,
  MeetingNoteRecord,
  PartnerRecord,
  ReportRecord,
  UserProfile,
} from "@/lib/types";
import {
  calculateProjectProgress,
  isEventMissingDetails,
  isTaskOverdue,
} from "@/lib/utils";

export * from "@/lib/data/store";
export * from "@/lib/data/events";
export * from "@/lib/data/projects-tasks";
export * from "@/lib/data/templates";
export * from "@/lib/data/outreach";
export * from "@/lib/data/community-collabs";
export * from "@/lib/data/calendar";
export * from "@/lib/data/team";

import { listEvents } from "@/lib/data/events";
import { listOutreachRecords } from "@/lib/data/outreach";
import { listProjects, listTasks } from "@/lib/data/projects-tasks";
import {
  demoStores,
  getOrCreateDemoStore,
  logActivity,
} from "@/lib/data/store";

function omitId<T extends { id: string }>(record: T): Omit<T, "id"> {
  const copy = { ...record } as Partial<T>;
  delete copy.id;
  return copy as Omit<T, "id">;
}

export async function ensureSupabaseDemoSeeded(userId: string) {
  const supabase = await createServerSupabaseClient();
  const { count } = await supabase
    .from("tasks")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId);

  if ((count ?? 0) > 0) return;

  const seeded = createSimulatedDemoWorkspace(userId);
  if (seeded.events.length) {
    await supabase
      .from("events")
      .insert(seeded.events.map((item) => ({ ...omitId(item), user_id: userId })));
  }
  if (seeded.tasks.length) {
    await supabase.from("tasks").insert(
      seeded.tasks.map((item) => ({
        title: item.title,
        description: item.description,
        category: item.category,
        priority: item.priority,
        assigned_responsibility: item.assigned_responsibility,
        due_date: item.due_date,
        status: item.status,
        creation_source: item.creation_source,
        data_classification: item.data_classification,
        user_id: userId,
      }))
    );
  }
}

export async function getProfile(session: WorkspaceSession): Promise<UserProfile> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", session.userId)
      .maybeSingle();

    if (data) return data as UserProfile;
    return {
      id: session.userId,
      email: session.email,
      full_name: session.fullName,
      role_title: "Operations Coordinator",
      organisation: "DevCatalyst Operations Workspace",
      theme_preference: "light",
      is_demo_user: session.isDemoUser,
    };
  }

  return getOrCreateDemoStore(session).profile;
}

export async function updateProfile(
  session: WorkspaceSession,
  patch: Partial<
    Pick<UserProfile, "full_name" | "role_title" | "organisation" | "theme_preference">
  >
): Promise<UserProfile> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("profiles")
      .upsert(
        { id: session.userId, email: session.email, ...patch },
        { onConflict: "id" }
      )
      .select("*")
      .single();
    if (error) throw error;
    return data as UserProfile;
  }

  const store = getOrCreateDemoStore(session);
  store.profile = { ...store.profile, ...patch };
  return store.profile;
}

export async function listPartners(
  session: WorkspaceSession
): Promise<PartnerRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("partners")
      .select("*")
      .order("data_classification", { ascending: true })
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as PartnerRecord[];
  }

  const pub = getPublicSeedData().partners;
  const store = getOrCreateDemoStore(session);
  return [...store.partners, ...pub];
}

export async function updatePartner(
  session: WorkspaceSession,
  id: string,
  patch: Partial<PartnerRecord>
): Promise<PartnerRecord> {
  const all = await listPartners(session);
  const existing = all.find((p) => p.id === id);
  if (!existing) throw new Error("Partner record not found.");
  if (existing.data_classification === "Public Verified") {
    throw new Error("Public Verified partner records are read-only.");
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.partners.findIndex((p) => p.id === id);
  if (idx === -1) throw new Error("Partner record not found.");
  store.partners[idx] = {
    ...store.partners[idx],
    ...patch,
    id,
    updated_at: new Date().toISOString(),
  };
  return store.partners[idx];
}

export async function listKnowledgeSources(
  session: WorkspaceSession
): Promise<KnowledgeSourceRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("knowledge_sources")
      .select("*")
      .order("extracted_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as KnowledgeSourceRecord[];
  }
  return getPublicSeedData().sources;
}

export async function listKnowledgeRecords(
  session: WorkspaceSession,
  includeArchived = false
): Promise<KnowledgeRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("knowledge_records")
      .select("*")
      .order("category", { ascending: true })
      .order("title", { ascending: true });
    if (!includeArchived) {
      query = query.eq("is_archived", false);
    }
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as KnowledgeRecord[];
  }

  const pub = getPublicSeedData().knowledgeRecords;
  const userRecords = getOrCreateDemoStore(session).userKnowledgeRecords;
  const combined = [...userRecords, ...pub];
  return includeArchived ? combined : combined.filter((r) => !r.is_archived);
}

export async function searchKnowledgeRecords(
  session: WorkspaceSession,
  queryText: string,
  limit = 8
): Promise<KnowledgeRecord[]> {
  const clean = queryText.trim();
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase.rpc("search_knowledge_records", {
      query_text: clean,
      match_limit: limit,
    });
    if (!error && data) {
      return data as KnowledgeRecord[];
    }
  }

  const all = await listKnowledgeRecords(session, false);
  if (!clean) return all.slice(0, limit);

  const tokens = clean
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 1);

  return all
    .map((record) => {
      const hay = `${record.title} ${record.category} ${record.content}`.toLowerCase();
      let score = 0;
      if (hay.includes(clean.toLowerCase())) score += 10;
      for (const tok of tokens) {
        if (record.title.toLowerCase().includes(tok)) score += 4;
        if (record.category.toLowerCase().includes(tok)) score += 2;
        if (record.content.toLowerCase().includes(tok)) score += 1;
      }
      return { record, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.record);
}

export async function updateUserKnowledgeRecord(
  session: WorkspaceSession,
  id: string,
  patch: Partial<
    Pick<KnowledgeRecord, "title" | "content" | "category" | "source_url" | "is_archived">
  >
): Promise<KnowledgeRecord> {
  const all = await listKnowledgeRecords(session, true);
  const existing = all.find((r) => r.id === id);
  if (!existing) throw new Error("Knowledge record not found.");
  if (existing.data_classification === "Public Verified") {
    throw new Error("Public Verified knowledge records are read-only.");
  }

  const store = getOrCreateDemoStore(session);
  const idx = store.userKnowledgeRecords.findIndex((r) => r.id === id);
  if (idx === -1) throw new Error("Knowledge record not found.");
  store.userKnowledgeRecords[idx] = {
    ...store.userKnowledgeRecords[idx],
    ...patch,
    updated_at: new Date().toISOString(),
  };
  return store.userKnowledgeRecords[idx];
}

export async function listCommunications(
  session: WorkspaceSession
): Promise<CommunicationRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("communications")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []) as CommunicationRecord[];
  }
  return [...getOrCreateDemoStore(session).communications];
}

export async function saveCommunication(
  session: WorkspaceSession,
  input: Omit<CommunicationRecord, "id" | "user_id" | "created_at" | "updated_at"> & {
    id?: string;
  }
): Promise<CommunicationRecord> {
  const now = new Date().toISOString();
  const store = getOrCreateDemoStore(session);
  const created: CommunicationRecord = {
    ...input,
    id: input.id ?? crypto.randomUUID(),
    user_id: session.userId,
    created_at: now,
    updated_at: now,
  };
  store.communications.unshift(created);
  return created;
}

export async function listMeetingNotes(
  session: WorkspaceSession
): Promise<MeetingNoteRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("meeting_notes")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []) as MeetingNoteRecord[];
  }
  return [...getOrCreateDemoStore(session).meetingNotes];
}

export async function listReports(
  session: WorkspaceSession
): Promise<ReportRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("reports")
      .select("*")
      .order("created_at", { ascending: false });
    return (data ?? []) as ReportRecord[];
  }
  return [...getOrCreateDemoStore(session).reports];
}

export async function listConversations(
  session: WorkspaceSession
): Promise<AIConversation[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("ai_conversations")
      .select("*")
      .order("updated_at", { ascending: false });
    return (data ?? []) as AIConversation[];
  }
  return [...getOrCreateDemoStore(session).conversations];
}

export async function listMessages(
  session: WorkspaceSession,
  conversationId: string
): Promise<AIMessage[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("ai_messages")
      .select("*")
      .eq("conversation_id", conversationId)
      .order("created_at", { ascending: true });
    return (data ?? []) as AIMessage[];
  }
  return getOrCreateDemoStore(session).messages.filter(
    (m) => m.conversation_id === conversationId
  );
}

export async function listActivityLogs(
  session: WorkspaceSession
): Promise<ActivityLogRecord[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);
    return (data ?? []) as ActivityLogRecord[];
  }
  return [...getOrCreateDemoStore(session).activityLogs];
}

export async function resetDemoWorkspace(session: WorkspaceSession): Promise<void> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase.from("tasks").delete().eq("user_id", session.userId);
    await supabase
      .from("events")
      .delete()
      .eq("user_id", session.userId)
      .neq("data_classification", "Public Verified");
    await ensureSupabaseDemoSeeded(session.userId);
    return;
  }

  demoStores.delete(session.userId);
  getOrCreateDemoStore(session);
}

export async function getDashboardMetrics(
  session: WorkspaceSession
): Promise<DashboardMetrics> {
  const [events, partners, projects, tasks, outreach, activity] = await Promise.all([
    listEvents(session),
    listPartners(session),
    listProjects(session),
    listTasks(session),
    listOutreachRecords(session),
    listActivityLogs(session),
  ]);

  const actualNonFolderEvents = events.filter((e) => !e.is_community_folder);
  const conductedEvents = actualNonFolderEvents.filter(
    (e) => e.data_classification === "Public Verified" || e.status === "Completed"
  );
  const communityFolders = events.filter((e) => e.is_community_folder);
  const galleryPhotoCount = events.reduce((sum, e) => sum + (e.photo_count || 0), 0);

  // Never treat registration_count as actual_attendance!
  const eventsWithAttendance = conductedEvents.filter(
    (e) => e.actual_attendance !== null && e.actual_attendance !== undefined
  );
  const totalConfirmedAttendance = eventsWithAttendance.reduce(
    (sum, e) => sum + (e.actual_attendance ?? 0),
    0
  );

  const publicPartners = partners.filter(
    (p) => p.data_classification === "Public Verified"
  );
  const websiteCollaborators = publicPartners.filter(
    (p) => p.relationship_type === "Publicly listed collaborator"
  );
  const documentedEventPartners = publicPartners.filter(
    (p) => p.relationship_type !== "Publicly listed collaborator"
  );

  const categoryCounts = new Map<string, number>();
  for (const ev of conductedEvents) {
    categoryCounts.set(ev.category, (categoryCounts.get(ev.category) ?? 0) + 1);
  }

  const missingDetailsEventsCount = actualNonFolderEvents.filter((e) =>
    isEventMissingDetails(e)
  ).length;

  const activeProjects = projects.filter(
    (p) => p.status === "Active" || p.status === "Planning"
  );
  const upcomingEvents = actualNonFolderEvents.filter(
    (e) =>
      e.data_classification !== "Public Verified" &&
      (e.status === "Planned" ||
        e.status === "In Preparation" ||
        e.status === "Confirmed")
  );
  const pendingTasks = tasks.filter(
    (t) => t.status !== "Completed" && t.status !== "Not Applicable"
  );
  const overdueTasks = tasks.filter((t) => isTaskOverdue(t));
  const pendingOutreachApprovals = outreach.filter(
    (o) =>
      o.status === "Awaiting Approval" || o.approval_status === "Pending Review"
  );

  // Events conducted by year/month — ONLY include events that actually have a real date
  const periodCounts = new Map<string, number>();
  for (const ev of conductedEvents) {
    const dt = ev.start_at || ev.event_date;
    if (!dt) continue;
    const monthKey = dt.slice(0, 7); // YYYY-MM
    periodCounts.set(monthKey, (periodCounts.get(monthKey) ?? 0) + 1);
  }

  const eventsByPeriod = Array.from(periodCounts.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, count]) => ({ period, count }));

  const eventsByCategory = Array.from(categoryCounts.entries()).map(
    ([category, count]) => ({ category, count })
  );

  const attendanceByEvent = eventsWithAttendance.map((ev) => ({
    event: ev.title,
    attendance: ev.actual_attendance ?? 0,
    label: ev.attendance_display || String(ev.actual_attendance ?? 0),
  }));

  const projectCompletion = activeProjects.map((p) => {
    const pTasks = tasks.filter((t) => t.project_id === p.id);
    const applicable = pTasks.filter((t) => t.status !== "Not Applicable");
    const completed = applicable.filter((t) => t.status === "Completed").length;
    return {
      project: p.name,
      progress: calculateProjectProgress(pTasks),
      completed,
      total: applicable.length,
    };
  });

  const outreachCounts = new Map<string, number>();
  for (const o of outreach) {
    outreachCounts.set(o.status, (outreachCounts.get(o.status) ?? 0) + 1);
  }
  const outreachByStatus = Array.from(outreachCounts.entries()).map(
    ([status, count]) => ({ status, count })
  );

  const milestones = conductedEvents
    .map((ev) => ({
      id: ev.id,
      title: ev.title,
      category: ev.category,
      date: ev.start_at?.slice(0, 10) || ev.event_date || null,
      venue: ev.venue,
      collaborators: ev.associated_collaborators,
      photo_count: ev.photo_count,
      verification_status: ev.verification_status,
      source_url: ev.source_url,
    }))
    .sort((a, b) => {
      if (a.date && b.date) return b.date.localeCompare(a.date);
      if (a.date) return -1;
      if (b.date) return 1;
      return a.title.localeCompare(b.title);
    });

  return {
    portfolio: {
      totalEventsConducted: conductedEvents.length,
      communityFolderCount: communityFolders.length,
      totalConfirmedAttendance,
      attendanceCoverageEvents: eventsWithAttendance.length,
      attendanceTotalEvents: conductedEvents.length,
      publiclyDocumentedCollaborators: publicPartners.length,
      websiteCollaboratorsCount: websiteCollaborators.length,
      documentedEventPartnersCount: documentedEventPartners.length,
      eventCategoriesCount: categoryCounts.size,
      missingDetailsEventsCount,
      galleryPhotoCount,
    },
    operational: {
      activeProjectsCount: activeProjects.length,
      upcomingEventsCount: upcomingEvents.length,
      pendingTasksCount: pendingTasks.length,
      overdueTasksCount: overdueTasks.length,
      pendingOutreachApprovalsCount: pendingOutreachApprovals.length,
      totalWorkspaceTasks: tasks.filter((t) => t.status !== "Not Applicable").length,
    },
    charts: {
      eventsByPeriod,
      eventsByCategory,
      attendanceByEvent,
      projectCompletion,
      outreachByStatus,
    },
    milestones,
    recentActivity: activity.slice(0, 12),
  };
}

export async function createPartner(
  session: WorkspaceSession,
  input: Partial<PartnerRecord> & { organisation_name: string }
): Promise<PartnerRecord> {
  const now = new Date().toISOString();
  const created: PartnerRecord = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    organisation_name: input.organisation_name,
    organisation_category: input.organisation_category ?? null,
    relationship_type: input.relationship_type ?? "Prospective Partner",
    website_url: input.website_url ?? null,
    collaboration_interest: input.collaboration_interest ?? null,
    pipeline_stage: input.pipeline_stage ?? "Potential partner",
    last_interaction_date: input.last_interaction_date ?? null,
    next_follow_up_date: input.next_follow_up_date ?? null,
    assigned_responsibility: input.assigned_responsibility ?? null,
    notes: input.notes ?? null,
    source_url: null,
    extracted_at: null,
    data_classification: session.isDemoUser ? "Simulated" : "User Provided",
    created_at: now,
    updated_at: now,
  };
  getOrCreateDemoStore(session).partners.unshift(created);
  return created;
}

export async function deletePartner(
  session: WorkspaceSession,
  id: string
): Promise<void> {
  const all = await listPartners(session);
  const existing = all.find((p) => p.id === id);
  if (!existing) throw new Error("Partner record not found.");
  if (existing.data_classification === "Public Verified") {
    throw new Error("Public Verified partner records cannot be deleted.");
  }
  const store = getOrCreateDemoStore(session);
  store.partners = store.partners.filter((p) => p.id !== id);
}

export async function saveMeetingNote(
  session: WorkspaceSession,
  input: {
    title: string;
    raw_notes: string;
    meeting_date?: string | null;
    participants?: string | null;
    data_classification?: DataClassification;
  }
): Promise<MeetingNoteRecord> {
  const now = new Date().toISOString();
  const created: MeetingNoteRecord = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    title: input.title,
    raw_notes: input.raw_notes,
    meeting_date: input.meeting_date || null,
    participants: input.participants ?? null,
    related_event_id: null,
    related_partner_id: null,
    data_classification: input.data_classification ?? "User Provided",
    created_at: now,
    updated_at: now,
  };
  getOrCreateDemoStore(session).meetingNotes.unshift(created);
  return created;
}

export async function saveReport(
  session: WorkspaceSession,
  input: {
    id?: string;
    title: string;
    report_type: string;
    source_note_id?: string | null;
    content_markdown: string;
    verified_facts?: string[];
    proposed_recommendations?: string[];
    document_status?: "Draft" | "Finalized" | "Archived";
    data_classification?: DataClassification;
  }
): Promise<ReportRecord> {
  const now = new Date().toISOString();
  const created: ReportRecord = {
    id: input.id ?? crypto.randomUUID(),
    user_id: session.userId,
    title: input.title,
    report_type: input.report_type,
    source_note_id: input.source_note_id ?? null,
    content_markdown: input.content_markdown,
    verified_facts: input.verified_facts ?? [],
    proposed_recommendations: input.proposed_recommendations ?? [],
    document_status: input.document_status ?? "Draft",
    data_classification: input.data_classification ?? "AI Generated",
    created_at: now,
    updated_at: now,
  };
  getOrCreateDemoStore(session).reports.unshift(created);
  return created;
}

export async function createUserKnowledgeRecord(
  session: WorkspaceSession,
  input: {
    category: KnowledgeRecord["category"];
    title: string;
    content: string;
    source_url?: string | null;
  }
): Promise<KnowledgeRecord> {
  const now = new Date().toISOString();
  const created: KnowledgeRecord = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    source_id: null,
    category: input.category,
    title: input.title,
    content: input.content,
    metadata: {},
    source_url: input.source_url ?? null,
    extracted_at: now,
    is_archived: false,
    data_classification: "User Provided",
    created_at: now,
    updated_at: now,
  };
  getOrCreateDemoStore(session).userKnowledgeRecords.unshift(created);
  return created;
}

export async function previewSourceRefresh(session: WorkspaceSession): Promise<{
  checkedAt: string;
  items: Array<{
    id: string;
    entityType: "event" | "partner" | "knowledge_record";
    title: string;
    changeType: "new" | "modified" | "unchanged";
    sourceUrl: string | null;
    summary: string;
  }>;
}> {
  const seed = getPublicSeedData();
  const currentEvents = await listEvents(session);
  const items = seed.events.map((e) => {
    const match = currentEvents.find((c) => c.id === e.id);
    return {
      id: e.id,
      entityType: "event" as const,
      title: e.title,
      changeType: !match ? ("new" as const) : ("unchanged" as const),
      sourceUrl: e.source_url,
      summary: "Verified public event snapshot.",
    };
  });
  return { checkedAt: new Date().toISOString(), items };
}

export async function createConversation(
  session: WorkspaceSession,
  title: string
): Promise<AIConversation> {
  const now = new Date().toISOString();
  const created: AIConversation = {
    id: crypto.randomUUID(),
    user_id: session.userId,
    title,
    created_at: now,
    updated_at: now,
  };
  getOrCreateDemoStore(session).conversations.unshift(created);
  return created;
}

export async function appendConversationMessage(
  session: WorkspaceSession,
  msg: Omit<AIMessage, "id" | "user_id" | "created_at">
): Promise<AIMessage> {
  const now = new Date().toISOString();
  const created: AIMessage = {
    ...msg,
    id: crypto.randomUUID(),
    user_id: session.userId,
    created_at: now,
  };
  getOrCreateDemoStore(session).messages.push(created);
  return created;
}

export { logActivity };
