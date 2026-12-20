export type DataClassification =
  | "Public Verified"
  | "User Provided"
  | "Simulated"
  | "AI Generated";

export type WorkspaceRole = "Admin" | "Project Lead" | "Team Member";

export type EventStatus =
  | "Planned"
  | "In Preparation"
  | "Confirmed"
  | "Completed"
  | "Archived Gallery"
  | "Cancelled";

export type EventFormat = "Offline" | "Online" | "Hybrid";

export type VerificationStatus = "Verified" | "Partial" | "Missing Details";

export type ProjectStatus =
  | "Planning"
  | "Active"
  | "On Hold"
  | "Completed"
  | "Archived";

export type TaskStatus =
  | "Not Started"
  | "In Progress"
  | "Awaiting Approval"
  | "Blocked"
  | "Under Review"
  | "Completed"
  | "Not Applicable";

export const TASK_STATUSES: TaskStatus[] = [
  "Not Started",
  "In Progress",
  "Awaiting Approval",
  "Blocked",
  "Under Review",
  "Completed",
  "Not Applicable",
];

export type TaskPriority = "Low" | "Medium" | "High" | "Urgent";

export type OutreachStatus =
  | "Opportunity Added"
  | "Drafting"
  | "Awaiting Approval"
  | "Changes Requested"
  | "Approved"
  | "Sent"
  | "Follow-up Due"
  | "Response Received"
  | "In Discussion"
  | "Confirmed"
  | "Declined"
  | "Closed";

export const OUTREACH_STATUSES: OutreachStatus[] = [
  "Opportunity Added",
  "Drafting",
  "Awaiting Approval",
  "Changes Requested",
  "Approved",
  "Sent",
  "Follow-up Due",
  "Response Received",
  "In Discussion",
  "Confirmed",
  "Declined",
  "Closed",
];

export type OutreachApprovalStatus =
  | "Draft"
  | "Pending Review"
  | "Changes Requested"
  | "Approved";

export type OutreachOutcome =
  | "Open"
  | "In Discussion"
  | "Confirmed"
  | "Declined"
  | "Closed";

export const OUTREACH_EMAIL_TYPES = [
  "Partnership outreach",
  "Sponsorship requests",
  "Collaboration proposals",
  "Speaker invitations",
  "Follow-up emails",
  "Thank-you emails",
] as const;

export type OutreachEmailType = (typeof OUTREACH_EMAIL_TYPES)[number];

export type KnowledgeCategory =
  | "Organisation information"
  | "Events"
  | "Collaborators"
  | "Testimonials"
  | "FAQs"
  | "Communication policies"
  | "Collaboration guidelines";

export type CommunityCollabProgress =
  | "Not Replied"
  | "In Progress"
  | "Declined"
  | "Completed";

export const COMMUNITY_COLLAB_PROGRESSES: CommunityCollabProgress[] = [
  "Not Replied",
  "In Progress",
  "Declined",
  "Completed",
];

export type CommunityCollabChannel = "WhatsApp" | "Google Doc";

export const COMMUNITY_COLLAB_CHANNELS: CommunityCollabChannel[] = [
  "WhatsApp",
  "Google Doc",
];

export interface CommunityCollabRecord {
  id: string;
  workspace_id?: string | null;
  user_id?: string | null;
  contact_name: string;
  community_name: string | null;
  talking_to: string | null;
  email_sent_to: string;
  progress: CommunityCollabProgress;
  collaboration_type: string;
  communication_channel: CommunityCollabChannel;
  shared_link: string | null;
  notes: string | null;
  data_classification: DataClassification;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const KNOWLEDGE_CATEGORIES: KnowledgeCategory[] = [
  "Organisation information",
  "Events",
  "Collaborators",
  "Testimonials",
  "FAQs",
  "Communication policies",
  "Collaboration guidelines",
];

// Legacy type aliases preserved for backwards compatibility with older API callers
export type PipelineStage =
  | "Potential partner"
  | "Outreach drafted"
  | "Contacted"
  | "Discussion"
  | "Proposal shared"
  | "Confirmed"
  | "Completed"
  | "On hold";

export const PIPELINE_STAGES: PipelineStage[] = [
  "Potential partner",
  "Outreach drafted",
  "Contacted",
  "Discussion",
  "Proposal shared",
  "Confirmed",
  "Completed",
  "On hold",
];

export const COMMUNICATION_TYPES = [
  "Partnership outreach",
  "Sponsor follow-ups",
  "Meeting confirmations",
  "Speaker invitations",
  "Event reminders",
  "Volunteer communication",
  "Thank-you emails",
  "Internal team updates",
  "General enquiry responses",
] as const;

export type CommunicationType = (typeof COMMUNICATION_TYPES)[number];

export const REPORT_TYPES = [
  "Meeting agenda",
  "Minutes of meeting",
  "Decision summary",
  "Action items",
  "Weekly operations report",
  "Event preparation report",
  "Partnership status report",
  "Post-event report",
  "Standard operating procedure",
] as const;

export type ReportType = (typeof REPORT_TYPES)[number];

export interface UserProfile {
  id: string;
  email: string | null;
  full_name: string;
  role_title: string;
  organisation: string;
  theme_preference: "light" | "dark" | "system";
  is_demo_user: boolean;
}

export interface WorkspaceRecord {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  is_demo: boolean;
  default_sender_email: string;
  default_cc_email: string;
}

export interface TeamRecord {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
}

export interface WorkspaceMemberRecord {
  id: string;
  workspace_id: string;
  user_id: string | null;
  role: WorkspaceRole;
  display_name: string;
  email: string | null;
  title: string | null;
  status: "Active" | "Invited" | "Inactive";
  team_ids: string[];
  created_at: string;
}

export interface InvitationRecord {
  id: string;
  workspace_id: string;
  email: string;
  role: WorkspaceRole;
  team_ids: string[];
  invited_by_name: string;
  token: string;
  status: "Pending" | "Accepted" | "Revoked" | "Expired";
  expires_at: string;
  created_at: string;
}

export interface SpeakerInfo {
  name: string;
  role?: string | null;
  organisation?: string | null;
  topic?: string | null;
  public_permission?: boolean;
}

export interface EventPlanData {
  preparation_timeline: Array<{
    phase: string;
    timeframe: string;
    objectives: string[];
  }>;
  task_checklist: Array<{
    title: string;
    description: string;
    priority: TaskPriority;
    proposed_responsibility: string | null;
    suggested_due_days_before: number | null;
    category: string;
  }>;
  proposed_responsibilities: Array<{
    role: string;
    duties: string[];
  }>;
  logistics_checklist: string[];
  marketing_plan: string[];
  risk_assessment: Array<{
    risk: string;
    severity: "Low" | "Medium" | "High";
    mitigation: string;
  }>;
  event_day_agenda: Array<{
    time_slot: string;
    session: string;
    owner: string;
  }>;
  post_event_follow_up: string[];
}

export interface EventRecord {
  id: string;
  user_id: string | null;
  workspace_id?: string | null;
  title: string;
  category: string;
  gallery_tag: string | null;
  description: string | null;
  event_date: string | null;
  start_at: string | null;
  end_at: string | null;
  venue: string | null;
  event_format: EventFormat | null;
  registration_count: number | null;
  actual_attendance: number | null;
  attendance_display?: string | null;
  team_size: number | null;
  speaker_info: SpeakerInfo[];
  outcomes: string | null;
  gallery_url: string | null;
  official_event_url: string | null;
  status: EventStatus;
  photo_count: number;
  is_community_folder: boolean;
  associated_collaborators: string[];
  related_project_id: string | null;
  notes: string | null;
  ai_plan: EventPlanData | null;
  source_url: string | null;
  extracted_at: string | null;
  verification_status: VerificationStatus;
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export interface ApprovalProcurementRow {
  item: string;
  approver: string;
  status: "Pending" | "Approved" | "Ordered" | "Delivered" | "Not Applicable";
  supplier_quote: string;
  quantity: string;
  approved_cost: string;
  due_delivery_date: string;
}

export interface ProjectRecord {
  id: string;
  workspace_id: string;
  name: string;
  description: string | null;
  related_event_id: string | null;
  related_event_title?: string | null;
  event_type: string | null;
  event_format: EventFormat | null;
  lead_member_id: string | null;
  lead_name: string | null;
  team_member_ids: string[];
  start_date: string | null;
  end_date: string | null;
  registration_open_at: string | null;
  registration_close_at: string | null;
  submission_deadline_at: string | null;
  status: ProjectStatus;
  progress: number;
  applied_template_ids: string[];
  approval_tracker: ApprovalProcurementRow[];
  data_classification: DataClassification;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface TaskCommentRecord {
  id: string;
  task_id: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface TaskAttachmentRecord {
  id: string;
  task_id: string;
  label: string;
  url: string;
  added_by: string | null;
  created_at: string;
}

export interface TaskRecord {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  project_id: string | null;
  project_name?: string | null;
  phase: string | null;
  parent_task_id: string | null;
  title: string;
  description: string | null;
  category: string;
  related_event_id: string | null;
  related_partner_id: string | null;
  related_label: string | null;
  assigned_team_id: string | null;
  assigned_team_name: string | null;
  accountable_owner_id: string | null;
  assigned_responsibility: string | null;
  collaborator_ids: string[];
  collaborator_names: string[];
  priority: TaskPriority;
  start_date: string | null;
  due_date: string | null;
  relative_deadline_guidance: string | null;
  status: TaskStatus;
  deliverable: string | null;
  deliverable_confirmed: boolean;
  approval_required: boolean;
  approved_by: string | null;
  approved_at: string | null;
  is_recurring_weekly: boolean;
  dependency_ids: string[];
  comments?: TaskCommentRecord[];
  attachments?: TaskAttachmentRecord[];
  creation_source: string;
  created_by: string | null;
  completion_date: string | null;
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export type AnchorDateType =
  | "event_start"
  | "event_end"
  | "registration_open"
  | "registration_close"
  | "submission_deadline"
  | "manual";

export interface TemplateTaskDef {
  id: string;
  title: string;
  description: string;
  default_owner_placeholder: string;
  relative_deadline_guidance: string;
  relative_offset_days: number | null;
  anchor_type: AnchorDateType;
  deliverable: string | null;
  dependency_titles: string[];
  default_priority: TaskPriority;
  is_optional: boolean;
  applicable_event_types: string[];
  is_recurring_weekly: boolean;
  platform_tag: string | null;
  completion_rule: string | null;
}

export interface TemplatePhaseDef {
  id: string;
  name: string;
  section_group: string;
  sort_order: number;
  tasks: TemplateTaskDef[];
}

export interface TemplateRecord {
  id: string;
  workspace_id?: string | null;
  name: string;
  description: string;
  category: string;
  applicable_event_types: string[];
  template_version: number;
  original_source_document: string | null;
  owner_placeholders: Array<{ key: string; default_role: string }>;
  project_detail_fields: Array<{ field: string; placeholder: string }>;
  approval_procurement_items: Array<{
    item: string;
    approver: string;
    status: string;
    supplier_quote: string;
    quantity: string;
    approved_cost: string;
    due_delivery_date: string;
  }>;
  timeline_guide: Array<{ relative_timing: string; milestone: string }>;
  completion_rules: string[];
  completion_checklist: string[];
  is_protected: boolean;
  is_shared: boolean;
  is_ai_generated: boolean;
  created_by?: string | null;
  phases: TemplatePhaseDef[];
  created_at?: string;
  updated_at?: string;
}

export interface OutreachDraftVersion {
  id: string;
  outreach_id: string;
  version_number: number;
  subject: string;
  body: string;
  cc_addresses: string[];
  drafted_by: string | null;
  is_ai_generated: boolean;
  created_at: string;
}

export interface OutreachApprovalHistoryItem {
  id: string;
  outreach_id: string;
  action: string;
  actor_name: string;
  comments: string | null;
  previous_status: string | null;
  new_status: string | null;
  created_at: string;
}

export interface OutreachRecord {
  id: string;
  workspace_id?: string | null;
  organisation_name: string;
  organisation_website: string | null;
  industry: string | null;
  public_profile_url: string | null;
  point_of_contact: string | null;
  contact_designation: string | null;
  business_email: string | null;
  contact_source_url: string | null;
  outreach_purpose: string;
  related_event_id: string | null;
  related_project_id: string | null;
  related_label: string | null;
  collaboration_details: string | null;
  added_by_name: string | null;
  date_added: string;
  drafted_by_name: string | null;
  assigned_sender_name: string | null;
  sender_email_account: string | null;
  recipient_email: string | null;
  cc_addresses: string[];
  email_subject: string;
  email_body: string;
  supporting_document_links: string[];
  admin_reviewer_name: string | null;
  approval_status: OutreachApprovalStatus;
  approval_comments: string | null;
  approved_date: string | null;
  actual_sent_date: string | null;
  actual_sender_name: string | null;
  next_follow_up_date: string | null;
  last_response_date: string | null;
  response_summary: string | null;
  status: OutreachStatus;
  outcome: OutreachOutcome;
  internal_notes: string | null;
  drafts: OutreachDraftVersion[];
  history: OutreachApprovalHistoryItem[];
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export type CalendarEntryType =
  | "Historical Event"
  | "Upcoming Event"
  | "Project Milestone"
  | "Task Deadline"
  | "Registration Window"
  | "Partnership Follow-up"
  | "Internal Meeting"
  | "Custom";

export interface CalendarEntryRecord {
  id: string;
  workspace_id?: string | null;
  title: string;
  entry_type: "Internal Meeting" | "Project Milestone" | "Registration Window" | "Custom";
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  related_event_id: string | null;
  related_project_id: string | null;
  assigned_member_name: string | null;
  location_or_link: string | null;
  description: string | null;
  data_classification: DataClassification;
  created_at: string;
}

export interface UnifiedCalendarItem {
  id: string;
  source_kind: "event" | "task" | "project_registration" | "outreach_followup" | "calendar_entry";
  source_id: string;
  title: string;
  entry_type: CalendarEntryType;
  date: string; // YYYY-MM-DD in Asia/Kolkata
  start_at: string;
  end_at: string | null;
  all_day: boolean;
  related_event_id: string | null;
  related_project_id: string | null;
  assigned_member_name: string | null;
  status_label: string | null;
  location_or_link: string | null;
  description: string | null;
  editable: boolean;
  link_href: string;
  exported_google_event_id: string | null;
}

export interface GoogleCalendarConnectionStatus {
  configured: boolean;
  connected: boolean;
  account_email: string | null;
  selected_calendar_id: string | null;
  selected_calendar_name: string | null;
  last_synced_at: string | null;
  sync_status: string;
  calendars?: Array<{ id: string; summary: string; primary?: boolean }>;
}

export interface AppNotification {
  id: string;
  kind: "task_assigned" | "deadline_approaching" | "approval_requested" | "outreach_review" | "invitation";
  title: string;
  message: string;
  link_href: string | null;
  is_read: boolean;
  created_at: string;
}

export interface PartnerRecord {
  id: string;
  user_id: string | null;
  organisation_name: string;
  organisation_category: string | null;
  relationship_type: string;
  website_url: string | null;
  collaboration_interest: string | null;
  pipeline_stage: PipelineStage | null;
  last_interaction_date: string | null;
  next_follow_up_date: string | null;
  assigned_responsibility: string | null;
  notes: string | null;
  source_url: string | null;
  extracted_at: string | null;
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export interface CommunicationRecord {
  id: string;
  user_id: string;
  communication_type: string;
  tone: string;
  purpose: string | null;
  related_event_id: string | null;
  related_partner_id: string | null;
  related_label: string | null;
  to_addresses: string[];
  cc_addresses: string[];
  subject: string;
  body: string;
  document_status: "Draft" | "Reviewed" | "Archived";
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export interface MeetingNoteRecord {
  id: string;
  user_id: string;
  title: string;
  raw_notes: string;
  meeting_date: string | null;
  participants: string | null;
  related_event_id: string | null;
  related_partner_id: string | null;
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export interface ReportRecord {
  id: string;
  user_id: string;
  title: string;
  report_type: string;
  source_note_id: string | null;
  content_markdown: string;
  verified_facts: string[];
  proposed_recommendations: string[];
  document_status: "Draft" | "Finalized" | "Archived";
  data_classification: DataClassification;
  created_at: string;
  updated_at: string;
}

export interface KnowledgeSourceRecord {
  id: string;
  user_id: string | null;
  name: string;
  url: string;
  source_type: string;
  summary: string | null;
  extracted_at: string;
  data_classification: DataClassification;
}

export interface KnowledgeRecord {
  id: string;
  user_id: string | null;
  source_id: string | null;
  category: KnowledgeCategory;
  title: string;
  content: string;
  metadata: Record<string, unknown>;
  source_url: string | null;
  extracted_at: string;
  is_archived: boolean;
  data_classification: DataClassification;
  created_at?: string;
  updated_at?: string;
}

export interface AICitation {
  record_id: string;
  title: string;
  source_url: string | null;
  data_classification: DataClassification;
  category: string;
}

export interface AIConversation {
  id: string;
  user_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AIMessage {
  id: string;
  conversation_id: string;
  user_id: string;
  role: "user" | "assistant";
  content: string;
  citations: AICitation[];
  model_name: string | null;
  data_classification: DataClassification;
  created_at: string;
}

export interface ActivityLogRecord {
  id: string;
  user_id: string;
  action_type: string;
  entity_type: string;
  entity_id: string | null;
  entity_title: string;
  details: string | null;
  actor_name?: string | null;
  data_classification: DataClassification;
  created_at: string;
}

export interface DashboardMetrics {
  portfolio: {
    totalEventsConducted: number;
    communityFolderCount: number;
    totalConfirmedAttendance: number;
    attendanceCoverageEvents: number;
    attendanceTotalEvents: number;
    publiclyDocumentedCollaborators: number;
    websiteCollaboratorsCount: number;
    documentedEventPartnersCount: number;
    eventCategoriesCount: number;
    missingDetailsEventsCount: number;
    galleryPhotoCount: number;
  };
  operational: {
    activeProjectsCount: number;
    upcomingEventsCount: number;
    pendingTasksCount: number;
    overdueTasksCount: number;
    pendingOutreachApprovalsCount: number;
    totalWorkspaceTasks: number;
  };
  charts: {
    eventsByPeriod: Array<{ period: string; count: number }>;
    eventsByCategory: Array<{ category: string; count: number }>;
    attendanceByEvent: Array<{ event: string; attendance: number; label?: string }>;
    projectCompletion: Array<{ project: string; progress: number; completed: number; total: number }>;
    outreachByStatus: Array<{ status: string; count: number }>;
  };
  milestones: Array<{
    id: string;
    title: string;
    category: string;
    date: string | null;
    venue: string | null;
    collaborators: string[];
    photo_count: number;
    verification_status: VerificationStatus;
    source_url: string | null;
  }>;
  recentActivity: ActivityLogRecord[];
}
