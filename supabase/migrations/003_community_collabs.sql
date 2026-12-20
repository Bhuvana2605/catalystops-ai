-- CatalystOps AI — Community Collaborations Tracker Migration (Non-Destructive)
-- Target: Supabase PostgreSQL

create table if not exists public.community_collabs (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  user_id uuid references auth.users(id) on delete set null,
  contact_name text not null,
  community_name text,
  talking_to text,
  email_sent_to text not null default 'partnerships@devcatalyst.in',
  progress text not null default 'Not Replied'
    check (progress in ('Not Replied', 'In Progress', 'Declined', 'Completed')),
  collaboration_type text not null default '',
  communication_channel text not null default 'WhatsApp'
    check (communication_channel in ('WhatsApp', 'Google Doc')),
  shared_link text,
  notes text,
  data_classification text not null default 'User Provided'
    check (data_classification in ('Public Verified', 'User Provided', 'Simulated', 'AI Generated')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_community_collabs_workspace on public.community_collabs(workspace_id);
create index if not exists idx_community_collabs_user on public.community_collabs(user_id);
create index if not exists idx_community_collabs_progress on public.community_collabs(progress);

create or replace function public.set_community_collabs_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_community_collabs_updated_at on public.community_collabs;
create trigger trg_community_collabs_updated_at
  before update on public.community_collabs
  for each row execute function public.set_community_collabs_updated_at();

alter table public.community_collabs enable row level security;

drop policy if exists "Users can view their community collabs" on public.community_collabs;
create policy "Users can view their community collabs"
  on public.community_collabs for select
  using (auth.uid() = user_id or auth.uid() = created_by);

drop policy if exists "Users can insert their community collabs" on public.community_collabs;
create policy "Users can insert their community collabs"
  on public.community_collabs for insert
  with check (auth.uid() = user_id or auth.uid() = created_by);

drop policy if exists "Users can update their community collabs" on public.community_collabs;
create policy "Users can update their community collabs"
  on public.community_collabs for update
  using (auth.uid() = user_id or auth.uid() = created_by);

drop policy if exists "Users can delete their community collabs" on public.community_collabs;
create policy "Users can delete their community collabs"
  on public.community_collabs for delete
  using (auth.uid() = user_id or auth.uid() = created_by);
