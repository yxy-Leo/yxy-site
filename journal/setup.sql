-- ============================================================================
-- 自留地 · 我的日志 + 访客留言
-- ----------------------------------------------------------------------------
-- 在 Supabase SQL Editor 运行前，请确认 photography/setup.sql 已经执行过
-- （这里复用它的站长身份判断 public.is_photo_owner()）。
-- 署名保护函数 public.is_reserved_visitor_name() 也由 photography/setup.sql
-- 或根目录 visitor-name-guard.sql 创建；已有旧库请先运行 visitor-name-guard.sql。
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
    and not public.is_reserved_visitor_name(name)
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

-- 评论：可以挂在任意一篇日志或任意一条访客留言下。
-- 公开可读、访客免审核发布；只有站长可以删除。
create table if not exists public.journal_comments (
  id uuid primary key default gen_random_uuid(),
  target_type text not null check (target_type in ('log', 'guestbook')),
  target_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  content text not null check (char_length(btrim(content)) between 1 and 600),
  created_at timestamptz not null default now()
);

create index if not exists journal_comments_target_idx
  on public.journal_comments (target_type, target_id, created_at);

revoke all on table public.journal_comments from public, anon, authenticated;
grant select on table public.journal_comments to anon, authenticated;
grant insert on table public.journal_comments to anon, authenticated;
grant delete on table public.journal_comments to authenticated;

alter table public.journal_comments enable row level security;

drop policy if exists "journal comments public read" on public.journal_comments;
create policy "journal comments public read"
  on public.journal_comments
  for select
  to anon, authenticated
  using (true);

drop policy if exists "journal comments visitors insert" on public.journal_comments;
create policy "journal comments visitors insert"
  on public.journal_comments
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(name)) between 1 and 40
    and char_length(btrim(content)) between 1 and 600
    and not public.is_reserved_visitor_name(name)
    and (
      (target_type = 'log' and exists (
        select 1 from public.journal_logs l where l.id = journal_comments.target_id
      ))
      or (target_type = 'guestbook' and exists (
        select 1 from public.guestbook_messages g where g.id = journal_comments.target_id
      ))
    )
  );

drop policy if exists "journal comments owner delete" on public.journal_comments;
create policy "journal comments owner delete"
  on public.journal_comments
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 删除一篇日志或一条留言时，把它下面的评论一并清理掉。
create or replace function public.journal_comments_cleanup()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'journal_logs' then
    delete from public.journal_comments
     where target_type = 'log' and target_id = old.id;
  elsif tg_table_name = 'guestbook_messages' then
    delete from public.journal_comments
     where target_type = 'guestbook' and target_id = old.id;
  end if;
  return old;
end;
$$;

revoke all on function public.journal_comments_cleanup() from public, anon, authenticated;

drop trigger if exists journal_logs_cleanup_comments on public.journal_logs;
create trigger journal_logs_cleanup_comments
  after delete on public.journal_logs
  for each row execute function public.journal_comments_cleanup();

drop trigger if exists guestbook_messages_cleanup_comments on public.guestbook_messages;
create trigger guestbook_messages_cleanup_comments
  after delete on public.guestbook_messages
  for each row execute function public.journal_comments_cleanup();

notify pgrst, 'reload schema';
