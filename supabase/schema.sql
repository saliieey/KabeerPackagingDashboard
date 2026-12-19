-- ============================================================================
-- Kabeer Packaging SPC — Production Board (Supabase Schema)
-- Safe to run multiple times (idempotent).
-- Paste into: Supabase Dashboard -> SQL Editor -> Run
--
-- Recommended Auth setting:
--   Authentication -> Providers -> Email -> Enable Email
--   Authentication -> Sign In / Up -> Disable "Allow new users to sign up"
--   Then create staff logins manually under Authentication -> Users.
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. One row per job (prevents two users overwriting each other's changes)
create table if not exists public.jobs (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(trim(name)) > 0),
  status text not null check (status in ('pending', 'running', 'finished')),
  section text,
  location text,
  progress integer not null default 0 check (progress between 0 and 100),
  qty integer check (qty is null or qty >= 0),
  delivered boolean not null default false,
  sort_order bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by text,
  updated_by text,
  deleted_at timestamptz
);

create index if not exists jobs_active_status_order_idx
  on public.jobs (status, sort_order, created_at)
  where deleted_at is null;

-- 2. Single-row shared board metadata (editable board date, last updated info)
create table if not exists public.board_meta (
  id text primary key default 'default' check (id = 'default'),
  board_date text not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

insert into public.board_meta (id, board_date)
values ('default', to_char(now(), 'DD-MM-YY'))
on conflict (id) do nothing;

-- 3. Audit triggers: always stamp real timestamp and authenticated user email
create or replace function public.handle_jobs_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor text;
begin
  actor := nullif(trim(coalesce(auth.jwt() ->> 'email', '')), '');
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := coalesce(actor, new.created_by, 'unknown');
    new.updated_by := coalesce(actor, new.updated_by, 'unknown');
  else
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := coalesce(actor, old.updated_by);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_jobs_audit on public.jobs;
create trigger trg_jobs_audit
before insert or update on public.jobs
for each row execute function public.handle_jobs_audit();

create or replace function public.handle_board_meta_audit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  actor text;
begin
  actor := nullif(trim(coalesce(auth.jwt() ->> 'email', '')), '');
  new.updated_at := now();
  new.updated_by := coalesce(actor, old.updated_by);
  return new;
end;
$$;

drop trigger if exists trg_board_meta_audit on public.board_meta;
create trigger trg_board_meta_audit
before update on public.board_meta
for each row execute function public.handle_board_meta_audit();

-- 4. Role-Based Access Control (Admin can edit, all other signed-in staff are View-Only)
create table if not exists public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('admin', 'viewer')),
  created_at timestamptz not null default now()
);

revoke all on table public.user_roles from anon;
revoke all on table public.user_roles from authenticated;
grant select on table public.user_roles to authenticated;

alter table public.user_roles enable row level security;

drop policy if exists "Users can read own role" on public.user_roles;
create policy "Users can read own role"
  on public.user_roles for select
  to authenticated
  using (user_id = auth.uid());

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = auth.uid()
      and role = 'admin'
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_admin() from anon;
grant execute on function public.is_admin() to authenticated;

-- 5. Explicit table grants & Row Level Security (strict: signed-in read, admin-only write)
revoke all on table public.jobs from anon;
revoke all on table public.board_meta from anon;
grant select, insert, update on table public.jobs to authenticated;
grant select, insert, update on table public.board_meta to authenticated;

alter table public.jobs enable row level security;
alter table public.board_meta enable row level security;

drop policy if exists "Authenticated users can read jobs" on public.jobs;
create policy "Authenticated users can read jobs"
  on public.jobs for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can insert jobs" on public.jobs;
drop policy if exists "Admins can insert jobs" on public.jobs;
create policy "Admins can insert jobs"
  on public.jobs for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Authenticated users can update jobs" on public.jobs;
drop policy if exists "Admins can update jobs" on public.jobs;
create policy "Admins can update jobs"
  on public.jobs for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Note: No DELETE policy intentionally. Jobs are soft-deleted via deleted_at
-- so accidental removals can always be undone or audited.

drop policy if exists "Authenticated users can read board meta" on public.board_meta;
create policy "Authenticated users can read board meta"
  on public.board_meta for select
  to authenticated
  using (true);

drop policy if exists "Authenticated users can update board meta" on public.board_meta;
drop policy if exists "Admins can update board meta" on public.board_meta;
create policy "Admins can update board meta"
  on public.board_meta for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Authenticated users can insert board meta" on public.board_meta;
drop policy if exists "Admins can insert board meta" on public.board_meta;
create policy "Admins can insert board meta"
  on public.board_meta for insert
  to authenticated
  with check (id = 'default' and public.is_admin());

-- 6. Enable Supabase Realtime for live multi-user sync
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'jobs'
    ) then
      alter publication supabase_realtime add table public.jobs;
    end if;

    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'board_meta'
    ) then
      alter publication supabase_realtime add table public.board_meta;
    end if;
  end if;
end $$;
