-- ============================================================================
-- 自留地 · 提问箱（匿名 / 署名提问 + 站长回答 + 访客留言）
-- ----------------------------------------------------------------------------
-- 前置：
--   1. photography/setup.sql 已经执行（这里复用 public.is_photo_owner()）。
--   2. visitor-name-guard.sql 或新版 photography/setup.sql 已经创建
--      public.is_reserved_visitor_name()。
-- 在 Supabase Dashboard → SQL Editor 里粘贴整段并 Run 一次即可。
-- 可以重复执行，不会删除已有提问、回答或留言。
-- ============================================================================

-- 提问：公开可读；访客可以匿名或署名提问；只有站长可以删除。
create table if not exists public.qa_questions (
  id uuid primary key default gen_random_uuid(),
  content text not null check (char_length(btrim(content)) between 1 and 1000),
  asker_name text check (asker_name is null or char_length(btrim(asker_name)) between 1 and 40),
  created_at timestamptz not null default now()
);

create index if not exists qa_questions_feed_idx
  on public.qa_questions (created_at desc);

revoke all on table public.qa_questions from public, anon, authenticated;
grant select on table public.qa_questions to anon, authenticated;
grant insert on table public.qa_questions to anon, authenticated;
grant delete on table public.qa_questions to authenticated;

alter table public.qa_questions enable row level security;

drop policy if exists "qa questions public read" on public.qa_questions;
create policy "qa questions public read"
  on public.qa_questions
  for select
  to anon, authenticated
  using (true);

drop policy if exists "qa questions visitors insert" on public.qa_questions;
create policy "qa questions visitors insert"
  on public.qa_questions
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(content)) between 1 and 1000
    and (
      asker_name is null
      or (
        char_length(btrim(asker_name)) between 1 and 40
        and not public.is_reserved_visitor_name(asker_name)
      )
    )
  );

drop policy if exists "qa questions owner delete" on public.qa_questions;
create policy "qa questions owner delete"
  on public.qa_questions
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 站长回答：公开可读；只有站长可以发布、修改和删除；每个提问最多一条回答。
-- 没有 UPDATE / DELETE 给访客的策略，也没有给 anon 的任何写权限。
create table if not exists public.qa_answers (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null unique references public.qa_questions(id) on delete cascade,
  content text not null check (char_length(btrim(content)) between 1 and 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

revoke all on table public.qa_answers from public, anon, authenticated;
grant select on table public.qa_answers to anon, authenticated;
grant insert, update, delete on table public.qa_answers to authenticated;

alter table public.qa_answers enable row level security;

drop policy if exists "qa answers public read" on public.qa_answers;
create policy "qa answers public read"
  on public.qa_answers
  for select
  to anon, authenticated
  using (true);

drop policy if exists "qa answers owner insert" on public.qa_answers;
create policy "qa answers owner insert"
  on public.qa_answers
  for insert
  to authenticated
  with check (public.is_photo_owner());

drop policy if exists "qa answers owner update" on public.qa_answers;
create policy "qa answers owner update"
  on public.qa_answers
  for update
  to authenticated
  using (public.is_photo_owner())
  with check (public.is_photo_owner());

drop policy if exists "qa answers owner delete" on public.qa_answers;
create policy "qa answers owner delete"
  on public.qa_answers
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 访客留言：公开可读；访客可以匿名或署名留言；只有站长可以删除。
-- 删除提问时，它下面的回答和留言会被外键级联一起清理。
create table if not exists public.qa_comments (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.qa_questions(id) on delete cascade,
  name text check (name is null or char_length(btrim(name)) between 1 and 40),
  content text not null check (char_length(btrim(content)) between 1 and 600),
  created_at timestamptz not null default now()
);

create index if not exists qa_comments_question_idx
  on public.qa_comments (question_id, created_at);

revoke all on table public.qa_comments from public, anon, authenticated;
grant select on table public.qa_comments to anon, authenticated;
grant insert on table public.qa_comments to anon, authenticated;
grant delete on table public.qa_comments to authenticated;

alter table public.qa_comments enable row level security;

drop policy if exists "qa comments public read" on public.qa_comments;
create policy "qa comments public read"
  on public.qa_comments
  for select
  to anon, authenticated
  using (true);

drop policy if exists "qa comments visitors insert" on public.qa_comments;
create policy "qa comments visitors insert"
  on public.qa_comments
  for insert
  to anon, authenticated
  with check (
    char_length(btrim(content)) between 1 and 600
    and (
      name is null
      or (
        char_length(btrim(name)) between 1 and 40
        and not public.is_reserved_visitor_name(name)
      )
    )
    and exists (
      select 1 from public.qa_questions q where q.id = qa_comments.question_id
    )
  );

drop policy if exists "qa comments owner delete" on public.qa_comments;
create policy "qa comments owner delete"
  on public.qa_comments
  for delete
  to authenticated
  using (public.is_photo_owner());

notify pgrst, 'reload schema';
