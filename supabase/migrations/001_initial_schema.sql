-- CatalystOps AI — Initial Database Schema & Row Level Security
-- Target: Supabase PostgreSQL

create extension if not exists "pgcrypto";

-- Shared classification type check helper
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null default 'Bhuvana Sri Chikoti',
  role_title text not null default 'Operations & Virtual Assistance Lead',
  organisation text not null default 'CatalystOps AI (Portfolio Workspace)',
  theme_preference text not null default 'light' check (theme_preference in ('light', 'dark', 'system')),
  is_demo_user boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create profile when an auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, email, full_name, is_demo_user)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', split_part(coalesce(new.email, 'Workspace User'), '@', 1)),
    coalesce((new.raw_user_meta_data->>'is_demo_user')::boolean, false)
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  title text not null,
  category text not null,
  gallery_tag text,
  description text,
  event_date date,
  venue text,
  status text not null default 'Planned' check (status in ('Planned', 'In Preparation', 'Confirmed', 'Completed', 'Archived Gallery', 'Cancelled')),
  photo_count integer not null default 0,
  is_community_folder boolean not null default false,
  associated_collaborators text[] not null default '{}',
  notes text,
  ai_plan jsonb,
  source_url text,
  extracted_at timestamptz,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_events_user_id on public.events(user_id);
create index if not exists idx_events_classification on public.events(data_classification);
create index if not exists idx_events_status on public.events(status);

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

-- 3. partners
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  organisation_name text not null,
  organisation_category text,
  relationship_type text not null default 'Potential Partner',
  website_url text,
  collaboration_interest text,
  pipeline_stage text check (
    pipeline_stage is null or pipeline_stage in (
      'Potential partner',
      'Outreach drafted',
      'Contacted',
      'Discussion',
      'Proposal shared',
      'Confirmed',
      'Completed',
      'On hold'
    )
  ),
  last_interaction_date date,
  next_follow_up_date date,
  assigned_responsibility text,
  notes text,
  source_url text,
  extracted_at timestamptz,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_partners_user_id on public.partners(user_id);
create index if not exists idx_partners_classification on public.partners(data_classification);
create index if not exists idx_partners_stage on public.partners(pipeline_stage);

drop trigger if exists trg_partners_updated_at on public.partners;
create trigger trg_partners_updated_at
  before update on public.partners
  for each row execute function public.set_updated_at();

-- 4. tasks
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text,
  category text not null default 'General Operations',
  related_event_id uuid references public.events(id) on delete set null,
  related_partner_id uuid references public.partners(id) on delete set null,
  related_label text,
  priority text not null default 'Medium' check (priority in ('Low', 'Medium', 'High', 'Urgent')),
  assigned_responsibility text,
  due_date date,
  status text not null default 'To Do' check (status in ('To Do', 'In Progress', 'Awaiting Response', 'Under Review', 'Completed')),
  creation_source text not null default 'Manual',
  completion_date timestamptz,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_tasks_user_id on public.tasks(user_id);
create index if not exists idx_tasks_status on public.tasks(status);
create index if not exists idx_tasks_due_date on public.tasks(due_date);

drop trigger if exists trg_tasks_updated_at on public.tasks;
create trigger trg_tasks_updated_at
  before update on public.tasks
  for each row execute function public.set_updated_at();

-- 5. communications
create table if not exists public.communications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  communication_type text not null,
  tone text not null default 'Professional & Warm',
  purpose text,
  related_event_id uuid references public.events(id) on delete set null,
  related_partner_id uuid references public.partners(id) on delete set null,
  related_label text,
  to_addresses text[] not null default '{}',
  cc_addresses text[] not null default '{}',
  subject text not null,
  body text not null,
  document_status text not null default 'Draft' check (document_status in ('Draft', 'Reviewed', 'Archived')),
  data_classification text not null default 'AI Generated' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_communications_user_id on public.communications(user_id);

drop trigger if exists trg_communications_updated_at on public.communications;
create trigger trg_communications_updated_at
  before update on public.communications
  for each row execute function public.set_updated_at();

-- 6. meeting_notes
create table if not exists public.meeting_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  raw_notes text not null,
  meeting_date date,
  participants text,
  related_event_id uuid references public.events(id) on delete set null,
  related_partner_id uuid references public.partners(id) on delete set null,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_meeting_notes_user_id on public.meeting_notes(user_id);

drop trigger if exists trg_meeting_notes_updated_at on public.meeting_notes;
create trigger trg_meeting_notes_updated_at
  before update on public.meeting_notes
  for each row execute function public.set_updated_at();

-- 7. reports
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  report_type text not null,
  source_note_id uuid references public.meeting_notes(id) on delete set null,
  content_markdown text not null,
  verified_facts text[] not null default '{}',
  proposed_recommendations text[] not null default '{}',
  document_status text not null default 'Draft' check (document_status in ('Draft', 'Finalized', 'Archived')),
  data_classification text not null default 'AI Generated' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_reports_user_id on public.reports(user_id);

drop trigger if exists trg_reports_updated_at on public.reports;
create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

-- 8. knowledge_sources
create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  url text not null,
  source_type text not null default 'official_website',
  summary text,
  extracted_at timestamptz not null default now(),
  data_classification text not null default 'Public Verified' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_knowledge_sources_public_url
  on public.knowledge_sources(url)
  where user_id is null and data_classification = 'Public Verified';

drop trigger if exists trg_knowledge_sources_updated_at on public.knowledge_sources;
create trigger trg_knowledge_sources_updated_at
  before update on public.knowledge_sources
  for each row execute function public.set_updated_at();

-- 9. knowledge_records
create table if not exists public.knowledge_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  source_id uuid references public.knowledge_sources(id) on delete set null,
  category text not null check (
    category in (
      'Organisation information',
      'Events',
      'Collaborators',
      'Testimonials',
      'FAQs',
      'Communication policies',
      'Collaboration guidelines'
    )
  ),
  title text not null,
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  source_url text,
  extracted_at timestamptz not null default now(),
  is_archived boolean not null default false,
  data_classification text not null default 'Public Verified' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  tsv tsvector generated always as (
    to_tsvector('english', coalesce(title, '') || ' ' || coalesce(category, '') || ' ' || coalesce(content, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_knowledge_records_user_id on public.knowledge_records(user_id);
create index if not exists idx_knowledge_records_category on public.knowledge_records(category);
create index if not exists idx_knowledge_records_tsv on public.knowledge_records using gin(tsv);

drop trigger if exists trg_knowledge_records_updated_at on public.knowledge_records;
create trigger trg_knowledge_records_updated_at
  before update on public.knowledge_records
  for each row execute function public.set_updated_at();

-- 10. ai_conversations
create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'New Operations Session',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_ai_conversations_user_id on public.ai_conversations(user_id);

drop trigger if exists trg_ai_conversations_updated_at on public.ai_conversations;
create trigger trg_ai_conversations_updated_at
  before update on public.ai_conversations
  for each row execute function public.set_updated_at();

-- 11. ai_messages
create table if not exists public.ai_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.ai_conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  citations jsonb not null default '[]'::jsonb,
  model_name text,
  data_classification text not null default 'AI Generated' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now()
);

create index if not exists idx_ai_messages_conversation_id on public.ai_messages(conversation_id);
create index if not exists idx_ai_messages_user_id on public.ai_messages(user_id);

-- 12. activity_logs
create table if not exists public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  action_type text not null,
  entity_type text not null,
  entity_id text,
  entity_title text not null,
  details text,
  data_classification text not null default 'User Provided' check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_at timestamptz not null default now()
);

create index if not exists idx_activity_logs_user_id on public.activity_logs(user_id);
create index if not exists idx_activity_logs_created_at on public.activity_logs(created_at desc);

-- Full-text search RPC for grounded AI retrieval
create or replace function public.search_knowledge_records(query_text text, match_limit integer default 8)
returns setof public.knowledge_records
language sql
stable
as $$
  select kr.*
  from public.knowledge_records kr
  where kr.is_archived = false
    and (
      (kr.data_classification = 'Public Verified' and kr.user_id is null)
      or kr.user_id = auth.uid()
    )
    and (
      trim(coalesce(query_text, '')) = ''
      or kr.tsv @@ websearch_to_tsquery('english', query_text)
      or kr.title ilike '%' || query_text || '%'
      or kr.content ilike '%' || query_text || '%'
    )
  order by
    case
      when trim(coalesce(query_text, '')) = '' then 0
      else ts_rank(kr.tsv, websearch_to_tsquery('english', query_text))
    end desc,
    kr.extracted_at desc
  limit greatest(1, least(match_limit, 25));
$$;

-- ==========================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ==========================================

alter table public.profiles enable row level security;
alter table public.events enable row level security;
alter table public.partners enable row level security;
alter table public.tasks enable row level security;
alter table public.communications enable row level security;
alter table public.meeting_notes enable row level security;
alter table public.reports enable row level security;
alter table public.knowledge_sources enable row level security;
alter table public.knowledge_records enable row level security;
alter table public.ai_conversations enable row level security;
alter table public.ai_messages enable row level security;
alter table public.activity_logs enable row level security;

-- profiles: owner read/update only
drop policy if exists "profiles_select_own" on public.profiles;
create policy "profiles_select_own" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (auth.uid() = id);

-- events: Public Verified read-only for all authenticated users; private records isolated per user
drop policy if exists "events_select_public_or_own" on public.events;
create policy "events_select_public_or_own" on public.events
  for select using (
    (data_classification = 'Public Verified' and user_id is null)
    or user_id = auth.uid()
  );
drop policy if exists "events_insert_own" on public.events;
create policy "events_insert_own" on public.events
  for insert with check (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );
drop policy if exists "events_update_own" on public.events;
create policy "events_update_own" on public.events
  for update using (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );
drop policy if exists "events_delete_own" on public.events;
create policy "events_delete_own" on public.events
  for delete using (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );

-- partners: Public Verified read-only; private records isolated per user
drop policy if exists "partners_select_public_or_own" on public.partners;
create policy "partners_select_public_or_own" on public.partners
  for select using (
    (data_classification = 'Public Verified' and user_id is null)
    or user_id = auth.uid()
  );
drop policy if exists "partners_insert_own" on public.partners;
create policy "partners_insert_own" on public.partners
  for insert with check (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );
drop policy if exists "partners_update_own" on public.partners;
create policy "partners_update_own" on public.partners
  for update using (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );
drop policy if exists "partners_delete_own" on public.partners;
create policy "partners_delete_own" on public.partners
  for delete using (
    user_id = auth.uid()
    and data_classification <> 'Public Verified'
  );

-- tasks: strict per-user isolation
drop policy if exists "tasks_select_own" on public.tasks;
create policy "tasks_select_own" on public.tasks for select using (user_id = auth.uid());
drop policy if exists "tasks_insert_own" on public.tasks;
create policy "tasks_insert_own" on public.tasks for insert with check (user_id = auth.uid());
drop policy if exists "tasks_update_own" on public.tasks;
create policy "tasks_update_own" on public.tasks for update using (user_id = auth.uid());
drop policy if exists "tasks_delete_own" on public.tasks;
create policy "tasks_delete_own" on public.tasks for delete using (user_id = auth.uid());

-- communications: strict per-user isolation
drop policy if exists "communications_select_own" on public.communications;
create policy "communications_select_own" on public.communications for select using (user_id = auth.uid());
drop policy if exists "communications_insert_own" on public.communications;
create policy "communications_insert_own" on public.communications for insert with check (user_id = auth.uid());
drop policy if exists "communications_update_own" on public.communications;
create policy "communications_update_own" on public.communications for update using (user_id = auth.uid());
drop policy if exists "communications_delete_own" on public.communications;
create policy "communications_delete_own" on public.communications for delete using (user_id = auth.uid());

-- meeting_notes: strict per-user isolation
drop policy if exists "meeting_notes_select_own" on public.meeting_notes;
create policy "meeting_notes_select_own" on public.meeting_notes for select using (user_id = auth.uid());
drop policy if exists "meeting_notes_insert_own" on public.meeting_notes;
create policy "meeting_notes_insert_own" on public.meeting_notes for insert with check (user_id = auth.uid());
drop policy if exists "meeting_notes_update_own" on public.meeting_notes;
create policy "meeting_notes_update_own" on public.meeting_notes for update using (user_id = auth.uid());
drop policy if exists "meeting_notes_delete_own" on public.meeting_notes;
create policy "meeting_notes_delete_own" on public.meeting_notes for delete using (user_id = auth.uid());

-- reports: strict per-user isolation
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own" on public.reports for select using (user_id = auth.uid());
drop policy if exists "reports_insert_own" on public.reports;
create policy "reports_insert_own" on public.reports for insert with check (user_id = auth.uid());
drop policy if exists "reports_update_own" on public.reports;
create policy "reports_update_own" on public.reports for update using (user_id = auth.uid());
drop policy if exists "reports_delete_own" on public.reports;
create policy "reports_delete_own" on public.reports for delete using (user_id = auth.uid());

-- knowledge_sources: Public Verified read-only; private records isolated per user
drop policy if exists "knowledge_sources_select_public_or_own" on public.knowledge_sources;
create policy "knowledge_sources_select_public_or_own" on public.knowledge_sources
  for select using (
    (data_classification = 'Public Verified' and user_id is null)
    or user_id = auth.uid()
  );
drop policy if exists "knowledge_sources_insert_own" on public.knowledge_sources;
create policy "knowledge_sources_insert_own" on public.knowledge_sources
  for insert with check (user_id = auth.uid() and data_classification <> 'Public Verified');
drop policy if exists "knowledge_sources_update_own" on public.knowledge_sources;
create policy "knowledge_sources_update_own" on public.knowledge_sources
  for update using (user_id = auth.uid() and data_classification <> 'Public Verified');
drop policy if exists "knowledge_sources_delete_own" on public.knowledge_sources;
create policy "knowledge_sources_delete_own" on public.knowledge_sources
  for delete using (user_id = auth.uid() and data_classification <> 'Public Verified');

-- knowledge_records: Public Verified read-only; user records isolated per user
drop policy if exists "knowledge_records_select_public_or_own" on public.knowledge_records;
create policy "knowledge_records_select_public_or_own" on public.knowledge_records
  for select using (
    (data_classification = 'Public Verified' and user_id is null)
    or user_id = auth.uid()
  );
drop policy if exists "knowledge_records_insert_own" on public.knowledge_records;
create policy "knowledge_records_insert_own" on public.knowledge_records
  for insert with check (user_id = auth.uid() and data_classification <> 'Public Verified');
drop policy if exists "knowledge_records_update_own" on public.knowledge_records;
create policy "knowledge_records_update_own" on public.knowledge_records
  for update using (user_id = auth.uid() and data_classification <> 'Public Verified');
drop policy if exists "knowledge_records_delete_own" on public.knowledge_records;
create policy "knowledge_records_delete_own" on public.knowledge_records
  for delete using (user_id = auth.uid() and data_classification <> 'Public Verified');

-- ai_conversations & ai_messages: strict per-user isolation
drop policy if exists "ai_conversations_all_own" on public.ai_conversations;
create policy "ai_conversations_all_own" on public.ai_conversations
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "ai_messages_all_own" on public.ai_messages;
create policy "ai_messages_all_own" on public.ai_messages
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- activity_logs: strict per-user isolation
drop policy if exists "activity_logs_select_own" on public.activity_logs;
create policy "activity_logs_select_own" on public.activity_logs for select using (user_id = auth.uid());
drop policy if exists "activity_logs_insert_own" on public.activity_logs;
create policy "activity_logs_insert_own" on public.activity_logs for insert with check (user_id = auth.uid());
