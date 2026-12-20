import { getOfficialSeedTemplates } from "@/lib/templates/seed-templates";
import { createSimulatedDemoWorkspace, getPublicSeedData } from "@/lib/demo-seed";
import type { WorkspaceSession } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type {
  ActivityLogRecord,
  AIConversation,
  AIMessage,
  AppNotification,
  CalendarEntryRecord,
  CommunicationRecord,
  CommunityCollabRecord,
  DataClassification,
  EventRecord,
  InvitationRecord,
  KnowledgeRecord,
  MeetingNoteRecord,
  OutreachRecord,
  PartnerRecord,
  ProjectRecord,
  ReportRecord,
  TaskRecord,
  TeamRecord,
  TemplateRecord,
  UserProfile,
  WorkspaceMemberRecord,
  WorkspaceRecord,
  WorkspaceRole,
} from "@/lib/types";

export interface DemoGoogleConnection {
  connected: boolean;
  account_email: string | null;
  selected_calendar_id: string | null;
  selected_calendar_name: string | null;
  last_synced_at: string | null;
  exported_links: Record<string, string>; // `${source_kind}:${source_id}` -> external_event_id
}

export interface DemoStore {
  profile: UserProfile;
  workspace: WorkspaceRecord;
  teams: TeamRecord[];
  members: WorkspaceMemberRecord[];
  invitations: InvitationRecord[];
  publicEventsOverride: EventRecord[];
  events: EventRecord[];
  projects: ProjectRecord[];
  partners: PartnerRecord[];
  tasks: TaskRecord[];
  templates: TemplateRecord[];
  outreachRecords: OutreachRecord[];
  communityCollabs: CommunityCollabRecord[];
  calendarEntries: CalendarEntryRecord[];
  googleConnection: DemoGoogleConnection;
  notifications: AppNotification[];
  communications: CommunicationRecord[];
  meetingNotes: MeetingNoteRecord[];
  reports: ReportRecord[];
  userKnowledgeRecords: KnowledgeRecord[];
  conversations: AIConversation[];
  messages: AIMessage[];
  activityLogs: ActivityLogRecord[];
}

const globalForDemo = globalThis as unknown as {
  __catalystDemoStores?: Map<string, DemoStore>;
};

export const demoStores =
  globalForDemo.__catalystDemoStores ?? new Map<string, DemoStore>();
globalForDemo.__catalystDemoStores = demoStores;

export function getOrCreateDemoStore(session: WorkspaceSession): DemoStore {
  const existing = demoStores.get(session.userId);
  if (existing) {
    if (!Array.isArray(existing.communityCollabs)) {
      existing.communityCollabs = [];
    }
    return existing;
  }

  const seeded = createSimulatedDemoWorkspace(session.userId);
  const pub = getPublicSeedData();
  const officialTemplates = getOfficialSeedTemplates();

  const store: DemoStore = {
    profile: {
      id: session.userId,
      email: session.email,
      full_name: session.fullName || "Workspace Admin",
      role_title: "Operations Coordinator",
      organisation: "CatalystOps AI — Operations Workspace",
      theme_preference: "light",
      is_demo_user: true,
    },
    workspace: seeded.workspace,
    teams: seeded.teams,
    members: seeded.members,
    invitations: seeded.invitations,
    publicEventsOverride: pub.events.map((e) => ({ ...e })),
    events: seeded.events,
    projects: seeded.projects,
    partners: seeded.partners,
    tasks: seeded.tasks,
    templates: officialTemplates.map((t) => ({ ...t })),
    outreachRecords: seeded.outreachRecords,
    communityCollabs: seeded.communityCollabs,
    calendarEntries: seeded.calendarEntries,
    googleConnection: {
      connected: false,
      account_email: null,
      selected_calendar_id: null,
      selected_calendar_name: null,
      last_synced_at: null,
      exported_links: {},
    },
    notifications: seeded.notifications,
    communications: seeded.communications,
    meetingNotes: seeded.meetingNotes,
    reports: seeded.reports,
    userKnowledgeRecords: [],
    conversations: seeded.conversations,
    messages: seeded.messages,
    activityLogs: seeded.activityLogs,
  };

  demoStores.set(session.userId, store);
  return store;
}

export async function getActiveWorkspaceContext(session: WorkspaceSession): Promise<{
  workspace: WorkspaceRecord;
  currentMember: WorkspaceMemberRecord;
  role: WorkspaceRole;
}> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data: memberships } = await supabase
      .from("workspace_members")
      .select("*, workspaces(*)")
      .eq("user_id", session.userId)
      .eq("status", "Active")
      .limit(1);

    if (memberships && memberships.length > 0) {
      const m = memberships[0] as unknown as {
        id: string;
        workspace_id: string;
        user_id: string;
        role: WorkspaceRole;
        display_name: string;
        email: string | null;
        title: string | null;
        status: "Active" | "Invited" | "Inactive";
        created_at: string;
        workspaces: WorkspaceRecord;
      };
      const { data: tmRows } = await supabase
        .from("team_memberships")
        .select("team_id")
        .eq("member_id", m.id);
      return {
        workspace: m.workspaces,
        currentMember: {
          id: m.id,
          workspace_id: m.workspace_id,
          user_id: m.user_id,
          role: m.role,
          display_name: m.display_name,
          email: m.email,
          title: m.title,
          status: m.status,
          team_ids: (tmRows ?? []).map((r: { team_id: string }) => r.team_id),
          created_at: m.created_at,
        },
        role: m.role,
      };
    }

    // Bootstrap personal/shared workspace for newly registered Supabase user
    const wsSlug = `ws-${session.userId.slice(0, 8)}`;
    const { data: ws } = await supabase
      .from("workspaces")
      .insert({
        name: session.isDemoUser
          ? "Portfolio Demo Workspace"
          : "DevCatalyst Operations Workspace",
        slug: wsSlug,
        timezone: "Asia/Kolkata",
        is_demo: session.isDemoUser,
        created_by: session.userId,
      })
      .select("*")
      .single();

    const workspace = (ws ?? {
      id: session.userId,
      name: "CatalystOps Workspace",
      slug: wsSlug,
      timezone: "Asia/Kolkata",
      is_demo: session.isDemoUser,
      default_sender_email: "partnerships@devcatalyst.in",
      default_cc_email: "devcatalyst.2025@gmail.com",
    }) as WorkspaceRecord;

    const defaultTeams = [
      "Operations",
      "Marketing",
      "Design",
      "Technical",
      "Partnerships",
      "Logistics",
    ];
    if (ws) {
      await supabase.from("teams").insert(
        defaultTeams.map((name) => ({
          workspace_id: ws.id,
          name,
          description: `${name} team`,
        }))
      );
    }

    const { data: member } = await supabase
      .from("workspace_members")
      .insert({
        workspace_id: workspace.id,
        user_id: session.userId,
        role: "Admin",
        display_name: session.fullName,
        email: session.email,
        title: "Workspace Admin",
        status: "Active",
      })
      .select("*")
      .single();

    return {
      workspace,
      currentMember: {
        id: member?.id ?? session.userId,
        workspace_id: workspace.id,
        user_id: session.userId,
        role: "Admin",
        display_name: session.fullName,
        email: session.email,
        title: "Workspace Admin",
        status: "Active",
        team_ids: [],
        created_at: new Date().toISOString(),
      },
      role: "Admin",
    };
  }

  const store = getOrCreateDemoStore(session);
  const member =
    store.members.find((m) => m.user_id === session.userId) ?? store.members[0];
  return {
    workspace: store.workspace,
    currentMember: member,
    role: member.role,
  };
}

export function assertRole(
  role: WorkspaceRole,
  allowed: WorkspaceRole[],
  actionLabel: string
) {
  if (!allowed.includes(role)) {
    throw new Error(
      `Permission denied: ${role} role cannot ${actionLabel}. Required: ${allowed.join(" or ")}.`
    );
  }
}

export async function logActivity(
  session: WorkspaceSession,
  entry: {
    action_type: string;
    entity_type: string;
    entity_id?: string | null;
    entity_title: string;
    details?: string | null;
    data_classification?: DataClassification;
  }
) {
  const classification = entry.data_classification ?? "User Provided";
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    await supabase.from("activity_logs").insert({
      user_id: session.userId,
      action_type: entry.action_type,
      entity_type: entry.entity_type,
      entity_id: entry.entity_id ?? null,
      entity_title: entry.entity_title,
      details: entry.details ?? null,
      actor_name: session.fullName,
      data_classification: classification,
    });
    return;
  }

  const store = getOrCreateDemoStore(session);
  store.activityLogs.unshift({
    id: crypto.randomUUID(),
    user_id: session.userId,
    action_type: entry.action_type,
    entity_type: entry.entity_type,
    entity_id: entry.entity_id ?? null,
    entity_title: entry.entity_title,
    details: entry.details ?? null,
    actor_name: session.fullName,
    data_classification: classification,
    created_at: new Date().toISOString(),
  });
}

export async function pushNotification(
  session: WorkspaceSession,
  notif: Omit<AppNotification, "id" | "is_read" | "created_at"> & {
    recipientUserId?: string | null;
    recipientName?: string | null;
  }
) {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { workspace } = await getActiveWorkspaceContext(session);
    await supabase.from("notifications").insert({
      workspace_id: workspace.id,
      recipient_user_id: notif.recipientUserId ?? session.userId,
      recipient_name: notif.recipientName ?? null,
      kind: notif.kind,
      title: notif.title,
      message: notif.message,
      link_href: notif.link_href ?? null,
    });
    return;
  }

  const store = getOrCreateDemoStore(session);
  store.notifications.unshift({
    id: crypto.randomUUID(),
    kind: notif.kind,
    title: notif.title,
    message: notif.message,
    link_href: notif.link_href ?? null,
    is_read: false,
    created_at: new Date().toISOString(),
  });
}

export async function listNotifications(
  session: WorkspaceSession
): Promise<AppNotification[]> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    const { data } = await supabase
      .from("notifications")
      .select("*")
      .eq("recipient_user_id", session.userId)
      .order("created_at", { ascending: false })
      .limit(25);
    return (data ?? []) as AppNotification[];
  }
  return [...getOrCreateDemoStore(session).notifications];
}

export async function markNotificationRead(
  session: WorkspaceSession,
  id?: string
): Promise<void> {
  if (session.mode === "supabase") {
    const supabase = await createServerSupabaseClient();
    let q = supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_user_id", session.userId);
    if (id) q = q.eq("id", id);
    await q;
    return;
  }
  const store = getOrCreateDemoStore(session);
  store.notifications = store.notifications.map((n) =>
    !id || n.id === id ? { ...n, is_read: true } : n
  );
}
