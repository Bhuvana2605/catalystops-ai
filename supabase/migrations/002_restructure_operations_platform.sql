-- CatalystOps AI — Operations Platform Restructuring Migration (Non-Destructive)
-- Target: Supabase PostgreSQL

-- 1. Workspaces & Team Collaboration
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text not null unique,
  timezone text not null default 'Asia/Kolkata',
  is_demo boolean not null default false,
  default_sender_email text not null default 'partnerships@devcatalyst.in',
  default_cc_email text not null default 'devcatalyst.2025@gmail.com',
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_workspaces_updated_at on public.workspaces;
create trigger trg_workspaces_updated_at
  before update on public.workspaces
  for each row execute function public.set_updated_at();

create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'Team Member' check (role in ('Admin', 'Project Lead', 'Team Member')),
  display_name text not null,
  email text,
  title text,
  status text not null default 'Active' check (status in ('Active', 'Invited', 'Inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(workspace_id, user_id)
);

create index if not exists idx_workspace_members_workspace on public.workspace_members(workspace_id);
create index if not exists idx_workspace_members_user on public.workspace_members(user_id);

drop trigger if exists trg_workspace_members_updated_at on public.workspace_members;
create trigger trg_workspace_members_updated_at
  before update on public.workspace_members
  for each row execute function public.set_updated_at();

create table if not exists public.teams (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  description text,
  created_at timestamptz not null default now(),
  unique(workspace_id, name)
);

create table if not exists public.team_memberships (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  member_id uuid not null references public.workspace_members(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(team_id, member_id)
);

create table if not exists public.invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role text not null default 'Team Member' check (role in ('Admin', 'Project Lead', 'Team Member')),
  team_ids uuid[] not null default '{}',
  invited_by uuid references auth.users(id) on delete set null,
  token text not null unique default encode(gen_random_bytes(24), 'hex'),
  status text not null default 'Pending' check (status in ('Pending', 'Accepted', 'Revoked', 'Expired')),
  expires_at timestamptz not null default (now() + interval '14 days'),
  created_at timestamptz not null default now()
);

create index if not exists idx_invitations_workspace on public.invitations(workspace_id);
create index if not exists idx_invitations_email on public.invitations(lower(email));

-- RLS Helper Functions
create or replace function public.is_workspace_member(ws_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.workspace_members wm
    where wm.workspace_id = ws_id
      and wm.user_id = auth.uid()
      and wm.status = 'Active'
  );
$$;

create or replace function public.workspace_member_role(ws_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select wm.role
  from public.workspace_members wm
  where wm.workspace_id = ws_id
    and wm.user_id = auth.uid()
    and wm.status = 'Active'
  limit 1;
$$;

-- 2. Extend Events & Add Event Sources
alter table public.events
  add column if not exists workspace_id uuid references public.workspaces(id) on delete set null,
  add column if not exists start_at timestamptz,
  add column if not exists end_at timestamptz,
  add column if not exists event_format text check (event_format is null or event_format in ('Offline', 'Online', 'Hybrid')),
  add column if not exists registration_count integer,
  add column if not exists actual_attendance integer,
  add column if not exists team_size integer,
  add column if not exists speaker_info jsonb not null default '[]'::jsonb,
  add column if not exists outcomes text,
  add column if not exists gallery_url text,
  add column if not exists official_event_url text,
  add column if not exists related_project_id uuid,
  add column if not exists verification_status text not null default 'Partial' check (verification_status in ('Verified', 'Partial', 'Missing Details'));

create table if not exists public.event_sources (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  source_name text not null,
  source_url text not null,
  notes text,
  verified_at timestamptz not null default now()
);

-- 3. Templates & Template Versions (4 protected official templates + custom builder)
create table if not exists public.templates (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  name text not null,
  description text not null default '',
  category text not null,
  applicable_event_types text[] not null default '{}',
  template_version integer not null default 1,
  original_source_document text,
  owner_placeholders jsonb not null default '[]'::jsonb,
  timeline_guide jsonb not null default '[]'::jsonb,
  completion_rules text[] not null default '{}',
  completion_checklist text[] not null default '{}',
  approval_procurement_items jsonb not null default '[]'::jsonb,
  project_detail_fields jsonb not null default '[]'::jsonb,
  is_protected boolean not null default false,
  is_shared boolean not null default true,
  is_ai_generated boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_templates_updated_at on public.templates;
create trigger trg_templates_updated_at
  before update on public.templates
  for each row execute function public.set_updated_at();

create table if not exists public.template_phases (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  name text not null,
  description text,
  section_group text,
  sort_order integer not null default 0
);

create index if not exists idx_template_phases_template on public.template_phases(template_id, sort_order);

create table if not exists public.template_tasks (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  phase_id uuid not null references public.template_phases(id) on delete cascade,
  title text not null,
  description text,
  default_owner_placeholder text,
  relative_deadline_guidance text,
  relative_offset_days integer,
  anchor_type text check (anchor_type is null or anchor_type in ('event_start', 'event_end', 'registration_open', 'registration_close', 'submission_deadline', 'manual')),
  deliverable text,
  dependency_titles text[] not null default '{}',
  default_priority text not null default 'Medium' check (default_priority in ('Low', 'Medium', 'High', 'Urgent')),
  is_optional boolean not null default false,
  applicable_event_types text[] not null default '{}',
  is_recurring_weekly boolean not null default false,
  platform_tag text,
  completion_rule text,
  sort_order integer not null default 0
);

create index if not exists idx_template_tasks_template on public.template_tasks(template_id, sort_order);

create table if not exists public.template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.templates(id) on delete cascade,
  version_number integer not null,
  snapshot jsonb not null,
  changed_by uuid references auth.users(id) on delete set null,
  change_summary text,
  created_at timestamptz not null default now()
);

-- 4. Projects
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  name text not null,
  description text,
  related_event_id uuid references public.events(id) on delete set null,
  event_type text,
  event_format text check (event_format is null or event_format in ('Offline', 'Online', 'Hybrid')),
  lead_member_id uuid references public.workspace_members(id) on delete set null,
  lead_name text,
  team_member_ids uuid[] not null default '{}',
  start_date date,
  end_date date,
  registration_open_at timestamptz,
  registration_close_at timestamptz,
  submission_deadline_at timestamptz,
  status text not null default 'Planning' check (status in ('Planning', 'Active', 'On Hold', 'Completed', 'Archived')),
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  applied_template_ids uuid[] not null default '{}',
  approval_tracker jsonb not null default '[]'::jsonb,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_projects_workspace on public.projects(workspace_id);
create index if not exists idx_projects_event on public.projects(related_event_id);

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row execute function public.set_updated_at();

-- 5. Extend Tasks + Subtasks, Dependencies, Comments, Attachments
-- Safely update status check constraint on public.tasks without deleting rows
update public.tasks set status = 'Not Started' where status = 'To Do';
update public.tasks set status = 'Awaiting Approval' where status = 'Awaiting Response';

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check check (
    status in (
      'Not Started',
      'In Progress',
      'Awaiting Approval',
      'Blocked',
      'Under Review',
      'Completed',
      'Not Applicable'
    )
  );

alter table public.tasks
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade,
  add column if not exists project_id uuid references public.projects(id) on delete set null,
  add column if not exists phase text,
  add column if not exists parent_task_id uuid references public.tasks(id) on delete cascade,
  add column if not exists assigned_team_id uuid references public.teams(id) on delete set null,
  add column if not exists assigned_team_name text,
  add column if not exists accountable_owner_id uuid references public.workspace_members(id) on delete set null,
  add column if not exists collaborator_ids uuid[] not null default '{}',
  add column if not exists collaborator_names text[] not null default '{}',
  add column if not exists start_date date,
  add column if not exists relative_deadline_guidance text,
  add column if not exists deliverable text,
  add column if not exists deliverable_confirmed boolean not null default false,
  add column if not exists approval_required boolean not null default false,
  add column if not exists approved_by text,
  add column if not exists approved_at timestamptz,
  add column if not exists is_recurring_weekly boolean not null default false,
  add column if not exists created_by uuid references auth.users(id) on delete set null;

create index if not exists idx_tasks_workspace on public.tasks(workspace_id);
create index if not exists idx_tasks_project on public.tasks(project_id);
create index if not exists idx_tasks_parent on public.tasks(parent_task_id);

create table if not exists public.task_dependencies (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  depends_on_task_id uuid not null references public.tasks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(task_id, depends_on_task_id),
  check (task_id <> depends_on_task_id)
);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.task_attachments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks(id) on delete cascade,
  label text not null,
  url text not null,
  added_by text,
  created_at timestamptz not null default now()
);

-- 6. Centralised Partnership & Email Outreach
create table if not exists public.outreach_organisations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  name text not null,
  normalised_name text not null,
  website_url text,
  normalised_domain text,
  industry text,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outreach_org_norm on public.outreach_organisations(normalised_name);
create index if not exists idx_outreach_org_domain on public.outreach_organisations(normalised_domain);

create table if not exists public.outreach_contacts (
  id uuid primary key default gen_random_uuid(),
  organisation_id uuid not null references public.outreach_organisations(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  full_name text not null,
  designation text,
  business_email text,
  normalised_email text,
  profile_url text,
  contact_source_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_outreach_contacts_email on public.outreach_contacts(normalised_email);

create table if not exists public.outreach_records (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  organisation_id uuid references public.outreach_organisations(id) on delete set null,
  contact_id uuid references public.outreach_contacts(id) on delete set null,
  organisation_name text not null,
  organisation_website text,
  industry text,
  public_profile_url text,
  point_of_contact text,
  contact_designation text,
  business_email text,
  contact_source_url text,
  outreach_purpose text not null,
  related_event_id uuid references public.events(id) on delete set null,
  related_project_id uuid references public.projects(id) on delete set null,
  collaboration_details text,
  added_by_id uuid references auth.users(id) on delete set null,
  added_by_name text,
  date_added date not null default current_date,
  drafted_by_name text,
  assigned_sender_name text,
  sender_email_account text,
  recipient_email text,
  cc_addresses text[] not null default array['devcatalyst.2025@gmail.com'],
  email_subject text not null default '',
  email_body text not null default '',
  supporting_document_links text[] not null default '{}',
  admin_reviewer_name text,
  approval_status text not null default 'Draft' check (approval_status in ('Draft', 'Pending Review', 'Changes Requested', 'Approved')),
  approval_comments text,
  approved_date timestamptz,
  actual_sent_date timestamptz,
  actual_sender_name text,
  next_follow_up_date date,
  last_response_date date,
  response_summary text,
  status text not null default 'Opportunity Added' check (
    status in (
      'Opportunity Added',
      'Drafting',
      'Awaiting Approval',
      'Changes Requested',
      'Approved',
      'Sent',
      'Follow-up Due',
      'Response Received',
      'In Discussion',
      'Confirmed',
      'Declined',
      'Closed'
    )
  ),
  outcome text not null default 'Open' check (outcome in ('Open', 'In Discussion', 'Confirmed', 'Declined', 'Closed')),
  internal_notes text,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_outreach_records_workspace on public.outreach_records(workspace_id);
create index if not exists idx_outreach_records_status on public.outreach_records(status);

drop trigger if exists trg_outreach_records_updated_at on public.outreach_records;
create trigger trg_outreach_records_updated_at
  before update on public.outreach_records
  for each row execute function public.set_updated_at();

create table if not exists public.outreach_drafts (
  id uuid primary key default gen_random_uuid(),
  outreach_id uuid not null references public.outreach_records(id) on delete cascade,
  version_number integer not null default 1,
  subject text not null,
  body text not null,
  cc_addresses text[] not null default '{}',
  drafted_by text,
  is_ai_generated boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.outreach_approval_history (
  id uuid primary key default gen_random_uuid(),
  outreach_id uuid not null references public.outreach_records(id) on delete cascade,
  action text not null,
  actor_name text not null,
  comments text,
  previous_status text,
  new_status text,
  created_at timestamptz not null default now()
);

-- 7. Calendar & Google Calendar Integration
create table if not exists public.calendar_entries (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  title text not null,
  entry_type text not null check (entry_type in ('Internal Meeting', 'Project Milestone', 'Registration Window', 'Custom')),
  start_at timestamptz not null,
  end_at timestamptz,
  all_day boolean not null default false,
  related_event_id uuid references public.events(id) on delete set null,
  related_project_id uuid references public.projects(id) on delete set null,
  assigned_member_name text,
  location_or_link text,
  description text,
  created_by uuid references auth.users(id) on delete set null,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.calendar_connections (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null default 'google',
  account_email text,
  selected_calendar_id text,
  selected_calendar_name text,
  access_token_encrypted text,
  refresh_token_encrypted text,
  token_expires_at timestamptz,
  last_synced_at timestamptz,
  sync_status text not null default 'Connected',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(user_id, provider)
);

create table if not exists public.calendar_external_links (
  id uuid primary key default gen_random_uuid(),
  connection_id uuid not null references public.calendar_connections(id) on delete cascade,
  source_kind text not null check (source_kind in ('event', 'task', 'calendar_entry', 'outreach_followup')),
  source_id uuid not null,
  external_calendar_id text not null,
  external_event_id text not null,
  last_exported_at timestamptz not null default now(),
  unique(connection_id, source_kind, source_id)
);

-- 8. Notifications & Activity History Extensions
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  recipient_user_id uuid references auth.users(id) on delete cascade,
  recipient_name text,
  kind text not null check (kind in ('task_assigned', 'deadline_approaching', 'approval_requested', 'outreach_review', 'invitation')),
  title text not null,
  message text not null,
  link_href text,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.activity_logs
  add column if not exists workspace_id uuid references public.workspaces(id) on delete cascade,
  add column if not exists actor_name text;

-- 9. Enable RLS on New Tables
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.teams enable row level security;
alter table public.team_memberships enable row level security;
alter table public.invitations enable row level security;
alter table public.event_sources enable row level security;
alter table public.templates enable row level security;
alter table public.template_phases enable row level security;
alter table public.template_tasks enable row level security;
alter table public.template_versions enable row level security;
alter table public.projects enable row level security;
alter table public.task_dependencies enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_attachments enable row level security;
alter table public.outreach_organisations enable row level security;
alter table public.outreach_contacts enable row level security;
alter table public.outreach_records enable row level security;
alter table public.outreach_drafts enable row level security;
alter table public.outreach_approval_history enable row level security;
alter table public.calendar_entries enable row level security;
alter table public.calendar_connections enable row level security;
alter table public.calendar_external_links enable row level security;
alter table public.notifications enable row level security;

-- Workspace & Membership Policies
drop policy if exists "workspaces_member_select" on public.workspaces;
create policy "workspaces_member_select" on public.workspaces
  for select using (is_demo = true or public.is_workspace_member(id) or created_by = auth.uid());

drop policy if exists "workspaces_admin_update" on public.workspaces;
create policy "workspaces_admin_update" on public.workspaces
  for update using (public.workspace_member_role(id) = 'Admin');

drop policy if exists "workspace_members_select" on public.workspace_members;
create policy "workspace_members_select" on public.workspace_members
  for select using (public.is_workspace_member(workspace_id) or user_id = auth.uid());

drop policy if exists "workspace_members_admin_manage" on public.workspace_members;
create policy "workspace_members_admin_manage" on public.workspace_members
  for all using (public.workspace_member_role(workspace_id) = 'Admin')
  with check (public.workspace_member_role(workspace_id) = 'Admin');

drop policy if exists "teams_member_select" on public.teams;
create policy "teams_member_select" on public.teams
  for select using (public.is_workspace_member(workspace_id));

drop policy if exists "teams_admin_manage" on public.teams;
create policy "teams_admin_manage" on public.teams
  for all using (public.workspace_member_role(workspace_id) = 'Admin')
  with check (public.workspace_member_role(workspace_id) = 'Admin');

drop policy if exists "invitations_admin_manage" on public.invitations;
create policy "invitations_admin_manage" on public.invitations
  for all using (public.workspace_member_role(workspace_id) = 'Admin')
  with check (public.workspace_member_role(workspace_id) = 'Admin');

-- Templates: protected/shared readable by workspace members; edits restricted to non-protected templates or creator/Admin
drop policy if exists "templates_select" on public.templates;
create policy "templates_select" on public.templates
  for select using (
    is_protected = true
    or workspace_id is null
    or public.is_workspace_member(workspace_id)
    or created_by = auth.uid()
  );

drop policy if exists "templates_insert" on public.templates;
create policy "templates_insert" on public.templates
  for insert with check (is_protected = false and (workspace_id is null or public.is_workspace_member(workspace_id)));

drop policy if exists "templates_update" on public.templates;
create policy "templates_update" on public.templates
  for update using (
    is_protected = false
    and (created_by = auth.uid() or public.workspace_member_role(workspace_id) = 'Admin')
  );

drop policy if exists "templates_delete" on public.templates;
create policy "templates_delete" on public.templates
  for delete using (
    is_protected = false
    and (created_by = auth.uid() or public.workspace_member_role(workspace_id) = 'Admin')
  );

-- Projects: workspace members can view; Admin / Project Lead can manage
drop policy if exists "projects_select" on public.projects;
create policy "projects_select" on public.projects
  for select using (
    (workspace_id is not null and public.is_workspace_member(workspace_id))
    or user_id = auth.uid()
  );

drop policy if exists "projects_insert" on public.projects;
create policy "projects_insert" on public.projects
  for insert with check (
    (workspace_id is not null and public.workspace_member_role(workspace_id) in ('Admin', 'Project Lead'))
    or user_id = auth.uid()
  );

drop policy if exists "projects_update" on public.projects;
create policy "projects_update" on public.projects
  for update using (
    (workspace_id is not null and public.workspace_member_role(workspace_id) in ('Admin', 'Project Lead'))
    or user_id = auth.uid()
  );

-- Outreach: workspace members can view & draft; only Admin can approve/review
drop policy if exists "outreach_select" on public.outreach_records;
create policy "outreach_select" on public.outreach_records
  for select using (
    (workspace_id is not null and public.is_workspace_member(workspace_id))
    or user_id = auth.uid()
  );

drop policy if exists "outreach_insert" on public.outreach_records;
create policy "outreach_insert" on public.outreach_records
  for insert with check (
    (workspace_id is not null and public.is_workspace_member(workspace_id))
    or user_id = auth.uid()
  );

drop policy if exists "outreach_update" on public.outreach_records;
create policy "outreach_update" on public.outreach_records
  for update using (
    (workspace_id is not null and public.is_workspace_member(workspace_id))
    or user_id = auth.uid()
  );

-- Calendar connections strictly per-user
drop policy if exists "calendar_connections_own" on public.calendar_connections;
create policy "calendar_connections_own" on public.calendar_connections
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Notifications per recipient
drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_own" on public.notifications
  for all using (recipient_user_id = auth.uid()) with check (recipient_user_id = auth.uid());
