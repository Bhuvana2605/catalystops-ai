import publicSeed from "../../data/devcatalyst-public-seed.json";
import type {
  ActivityLogRecord,
  AIConversation,
  AIMessage,
  AppNotification,
  CalendarEntryRecord,
  CommunicationRecord,
  CommunityCollabRecord,
  EventFormat,
  EventRecord,
  InvitationRecord,
  KnowledgeRecord,
  KnowledgeSourceRecord,
  MeetingNoteRecord,
  OutreachRecord,
  PartnerRecord,
  ProjectRecord,
  ReportRecord,
  TaskRecord,
  TeamRecord,
  WorkspaceMemberRecord,
  WorkspaceRecord,
} from "./types";
import { computeEventVerificationStatus } from "./utils";

function nowIso(minutesOffset = 0): string {
  return new Date(Date.now() + minutesOffset * 60_000).toISOString();
}

const KNOWN_PUBLIC_FORMATS: Record<string, EventFormat> = {
  "SummerSaaS 2026": "Hybrid",
  "Beacons AI Foundry 2K26": "Offline",
  "AWS SCD 2026": "Offline",
};

export const KNOWN_PUBLIC_DATES: Record<
  string,
  { event_date: string; start_at: string; end_at: string }
> = {
  "AWS 101": {
    event_date: "2025-12-13",
    start_at: "2025-12-13T09:00:00+05:30",
    end_at: "2025-12-13T17:00:00+05:30",
  },
  "They Got Hired. Why Didn't You?": {
    event_date: "2026-06-14",
    start_at: "2026-06-14T09:00:00+05:30",
    end_at: "2026-06-14T17:00:00+05:30",
  },
};

export const KNOWN_PUBLIC_CATEGORIES: Record<string, string> = {
  Inauguration: "Event",
  Algorand: "Workshop",
  "Youth Speak": "Collaboration Hackathon",
  "Agentic AI": "Workshop",
  SIH25: "Event",
  "AWS 101": "Event",
  "AWS Private GPT": "Workshop",
  "Catalyst Days 2026": "Flagship Event",
  "SummerSaaS 2026": "Community Collaboration Hackathon",
  "They Got Hired. Why Didn't You?": "Community Collaboration Workshop",
  "Beacons AI Foundry 2K26": "Community Collaboration Hackathon",
  "GLUG First Commit": "Event",
  "Kiro AWS": "Workshop",
  SIH26: "Event",
  "AWS SCD 2026": "Event",
};

export const KNOWN_PUBLIC_ATTENDANCE: Record<
  string,
  { value: number; display?: string }
> = {
  "AWS SCD 2026": { value: 300 },
  "Beacons AI Foundry 2K26": { value: 80 },
  SIH25: { value: 850, display: "800–900" },
  SIH26: { value: 850, display: "800–900" },
  "SummerSaaS 2026": { value: 500, display: "500+" },
};

const KNOWN_PUBLIC_TEAM_SIZE: Record<string, number> = {
  "AWS SCD 2026": 20, // 20+ DevCatalyst volunteers documented on testimonial page
};

const KNOWN_PUBLIC_OUTCOMES: Record<string, string> = {
  "They Got Hired. Why Didn't You?":
    "Co-organised with FreshGradPrep Community (Bhargavi M); DevCatalyst supported planning ~2 months ahead, volunteering, and coordination.",
  "AWS SCD 2026":
    "Supported AWS Student Community Day at Matrusri Engineering College with 20+ DevCatalyst volunteers across stage setup, speaker outreach, logistics, and on-ground coordination.",
  "Beacons AI Foundry 2K26":
    "Served as event partner for Beacon Technologies' 24-hour Agentic AI Hackathon at IIT Hyderabad campus in June 2026.",
  "SummerSaaS 2026":
    "Partnered with Centle India on SummerSaaS AI Hackathon 2026 bringing together students from 200+ colleges with a 36-hour onsite round at BITS Pilani, Hyderabad Campus.",
};

export function getPublicSeedData(): {
  sources: KnowledgeSourceRecord[];
  events: EventRecord[];
  partners: PartnerRecord[];
  knowledgeRecords: KnowledgeRecord[];
} {
  const ts = publicSeed.metadata.extracted_at;

  const sources: KnowledgeSourceRecord[] = publicSeed.knowledge_sources.map((s) => ({
    id: s.id,
    user_id: null,
    name: s.name,
    url: s.url,
    source_type: s.source_type,
    summary: s.summary,
    extracted_at: s.extracted_at,
    data_classification: "Public Verified",
  }));

  const events: EventRecord[] = publicSeed.events.map((e) => {
    const raw = e as typeof e & {
      start_at?: string | null;
      end_at?: string | null;
      actual_attendance?: number | null;
      attendance_display?: string | null;
    };
    const knownAttendance = KNOWN_PUBLIC_ATTENDANCE[e.title];
    const knownDate = KNOWN_PUBLIC_DATES[e.title];
    const eventDate = e.event_date ?? knownDate?.event_date ?? null;
    const base: EventRecord = {
      id: e.id,
      user_id: null,
      workspace_id: null,
      title: e.title,
      category: KNOWN_PUBLIC_CATEGORIES[e.title] ?? e.category,
      gallery_tag: e.gallery_tag,
      description: e.description,
      event_date: eventDate,
      start_at:
        raw.start_at ??
        knownDate?.start_at ??
        (eventDate ? `${eventDate}T09:00:00+05:30` : null),
      end_at: raw.end_at ?? knownDate?.end_at ?? null,
      venue: e.venue,
      event_format: KNOWN_PUBLIC_FORMATS[e.title] ?? null,
      registration_count: null,
      actual_attendance: raw.actual_attendance ?? knownAttendance?.value ?? null,
      attendance_display: raw.attendance_display ?? knownAttendance?.display ?? null,
      team_size: KNOWN_PUBLIC_TEAM_SIZE[e.title] ?? null,
      speaker_info: [],
      outcomes: KNOWN_PUBLIC_OUTCOMES[e.title] ?? null,
      gallery_url: e.source_url,
      official_event_url: e.source_url,
      status: e.status as EventRecord["status"],
      photo_count: e.photo_count,
      is_community_folder: e.is_community_folder,
      associated_collaborators: e.associated_collaborators,
      related_project_id: null,
      notes: e.notes,
      ai_plan: null,
      source_url: e.source_url,
      extracted_at: e.extracted_at,
      verification_status: "Partial",
      data_classification: "Public Verified",
      created_at: ts,
      updated_at: ts,
    };
    base.verification_status = computeEventVerificationStatus(base);
    return base;
  });

  const partners: PartnerRecord[] = publicSeed.partners.map((p) => ({
    id: p.id,
    user_id: null,
    organisation_name: p.organisation_name,
    organisation_category: p.organisation_category,
    relationship_type: p.relationship_type,
    website_url: p.website_url,
    collaboration_interest: p.collaboration_interest,
    pipeline_stage: null,
    last_interaction_date: null,
    next_follow_up_date: null,
    assigned_responsibility: null,
    notes: p.notes,
    source_url: p.source_url,
    extracted_at: p.extracted_at,
    data_classification: "Public Verified",
    created_at: ts,
    updated_at: ts,
  }));

  const knowledgeRecords: KnowledgeRecord[] = publicSeed.knowledge_records.map((k) => ({
    id: k.id,
    user_id: null,
    source_id: null,
    category: k.category as KnowledgeRecord["category"],
    title: k.title,
    content: k.content,
    metadata: k.metadata as Record<string, unknown>,
    source_url: k.source_url,
    extracted_at: k.extracted_at,
    is_archived: false,
    data_classification: "Public Verified",
    created_at: ts,
    updated_at: ts,
  }));

  return { sources, events, partners, knowledgeRecords };
}

export function createSimulatedDemoWorkspace(userId: string): {
  workspace: WorkspaceRecord;
  teams: TeamRecord[];
  members: WorkspaceMemberRecord[];
  invitations: InvitationRecord[];
  events: EventRecord[];
  projects: ProjectRecord[];
  partners: PartnerRecord[];
  tasks: TaskRecord[];
  outreachRecords: OutreachRecord[];
  communityCollabs: CommunityCollabRecord[];
  calendarEntries: CalendarEntryRecord[];
  notifications: AppNotification[];
  communications: CommunicationRecord[];
  meetingNotes: MeetingNoteRecord[];
  reports: ReportRecord[];
  conversations: AIConversation[];
  messages: AIMessage[];
  activityLogs: ActivityLogRecord[];
} {
  const workspaceId = `ws-${userId}`;

  const workspace: WorkspaceRecord = {
    id: workspaceId,
    name: "DevCatalyst Operations Workspace",
    slug: "operations-workspace",
    timezone: "Asia/Kolkata",
    is_demo: true,
    default_sender_email: "partnerships@devcatalyst.in",
    default_cc_email: "devcatalyst.2025@gmail.com",
  };

  const teams: TeamRecord[] = [
    { id: "team-ops", workspace_id: workspaceId, name: "Operations", description: "Core planning, approvals & run-of-show" },
    { id: "team-mkt", workspace_id: workspaceId, name: "Marketing", description: "Social media, reels, captions & promotion" },
    { id: "team-dsn", workspace_id: workspaceId, name: "Design", description: "Posters, banners, standees & certificates" },
    { id: "team-tech", workspace_id: workspaceId, name: "Technical", description: "Workshops, hackathon tracks, AV & Wi-Fi" },
    { id: "team-part", workspace_id: workspaceId, name: "Partnerships", description: "Sponsors, speakers & community outreach" },
    { id: "team-log", workspace_id: workspaceId, name: "Logistics", description: "Venue, seating, catering, supplies & check-in" },
  ];

  const members: WorkspaceMemberRecord[] = [
    {
      id: "mem-workspace-admin",
      workspace_id: workspaceId,
      user_id: userId,
      role: "Admin",
      display_name: "Workspace Admin",
      email: "admin@catalystops.local",
      title: "Operations Coordinator",
      status: "Active",
      team_ids: ["team-ops", "team-part"],
      created_at: nowIso(-60),
    },
  ];

  const activityLogs: ActivityLogRecord[] = [
    {
      id: "99991111-1111-4111-8111-111111111101",
      user_id: userId,
      action_type: "knowledge_import",
      entity_type: "event_directory",
      entity_id: null,
      entity_title: "DevCatalyst Event Portfolio (15 events + 1 Community Moments folder, 111 photos)",
      details: "Loaded verified public records from devcatalyst.in and confirmed event schedule/venues.",
      actor_name: "System Seed",
      data_classification: "Public Verified",
      created_at: nowIso(-30),
    },
  ];

  return {
    workspace,
    teams,
    members,
    invitations: [],
    events: [],
    projects: [],
    partners: [],
    tasks: [],
    outreachRecords: [],
    communityCollabs: [],
    calendarEntries: [],
    notifications: [],
    communications: [],
    meetingNotes: [],
    reports: [],
    conversations: [],
    messages: [],
    activityLogs,
  };
}
