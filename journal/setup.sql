-- ============================================================================
-- 自留地 · 我的日志 + 访客留言
-- ----------------------------------------------------------------------------
-- 在 Supabase SQL Editor 运行前，请确认 photography/setup.sql 已经执行过
-- （这里复用它的站长身份判断 public.is_photo_owner()）。
-- 可以重复执行，不会删除已有日志或留言。
-- ============================================================================

-- 站长日志：公开可读，只有站长可以发布、修改和删除。
create table if not exists public.journal_logs (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  content text not null check (char_length(btrim(content)) between 1 and 8000),
  log_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists journal_logs_feed_idx
  on public.journal_logs (log_date desc, created_at desc);

revoke all on table public.journal_logs from public, anon, authenticated;
grant select on table public.journal_logs to anon, authenticated;
grant insert, update, delete on table public.journal_logs to authenticated;

alter table public.journal_logs enable row level security;

drop policy if exists "journal logs public read" on public.journal_logs;
create policy "journal logs public read"
  on public.journal_logs
  for select
  to anon, authenticated
  using (true);

drop policy if exists "journal logs owner insert" on public.journal_logs;
create policy "journal logs owner insert"
  on public.journal_logs
  for insert
  to authenticated
  with check (public.is_photo_owner());

drop policy if exists "journal logs owner update" on public.journal_logs;
create policy "journal logs owner update"
  on public.journal_logs
  for update
  to authenticated
  using (public.is_photo_owner())
  with check (public.is_photo_owner());

drop policy if exists "journal logs owner delete" on public.journal_logs;
create policy "journal logs owner delete"
  on public.journal_logs
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 访客留言：任何人可以发布并立即公开；只有站长可以删除。
create table if not exists public.guestbook_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 40),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index if not exists guestbook_messages_feed_idx
  on public.guestbook_messages (created_at desc);

revoke all on table public.guestbook_messages from public, anon, authenticated;
grant select on table public.guestbook_messages to anon, authenticated;
grant insert on table public.guestbook_messages to anon, authenticated;
grant delete on table public.guestbook_messages to authenticated;

alter table public.guestbook_messages enable row level security;

drop policy if exists "guestbook messages public read" on public.guestbook_messages;
create policy "guestbook messages public read"
  on public.guestbook_messages
  for select
  to anon, authenticated
  using (true);

drop policy if exists "guestbook visitors insert" on public.guestbook_messages;
create policy "guestbook visitors insert"
  on public.guestbook_messages
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(name)) between 1 and 40
    and char_length(btrim(message)) between 1 and 1000
  );

drop policy if exists "guestbook owner delete" on public.guestbook_messages;
create policy "guestbook owner delete"
  on public.guestbook_messages
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 站长可以在后台一键清空全部访客留言。
create or replace function public.guestbook_clear_all()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
begin
  if not public.is_photo_owner() then
    raise exception using errcode = '42501', message = '只有站长可以清空留言。';
  end if;
  delete from public.guestbook_messages;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.guestbook_clear_all() from public;
grant execute on function public.guestbook_clear_all() to authenticated;

notify pgrst, 'reload schema';
