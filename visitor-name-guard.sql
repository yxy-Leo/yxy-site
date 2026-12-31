-- ============================================================================
-- 访客署名保护：不允许访客使用站长的名字 / 别名发布留言、评论或投稿照片
-- ----------------------------------------------------------------------------
-- 前置：photography/setup.sql 与 journal/setup.sql 已经执行。
-- 这个脚本可以重复执行，不会删除或修改已有内容。
-- 它只拦新内容，不会把已存在的留言或照片改名。
-- ============================================================================

begin;

-- 返回 true 时，该署名属于站长名字或常见别名，访客不能使用。
create or replace function public.is_reserved_visitor_name(p_name text)
returns boolean
language sql
immutable
set search_path = public
as $$
  with normalized as (
    select lower(normalize(coalesce(p_name, ''), NFKC)) as lowered
  ),
  shapes as (
    select
      lowered,
      regexp_replace(lowered, '[^a-z0-9]+', '', 'g') as compact,
      regexp_replace(lowered, '[[:space:]]+', '', 'g') as nospace
    from normalized
  )
  select
    nospace ~ '[杨楊]新宇'
    or compact like '%yxy%'
    or compact like '%anderson%'
    or compact like '%yangxinyu%'
    or compact like '%xinyuyang%'
    or lowered ~ '(^|[^a-z0-9])leo([^a-z0-9]|$)'
    or compact ~ '^(leo)+[0-9]*$'
  from shapes;
$$;

revoke all on function public.is_reserved_visitor_name(text) from public;
grant execute on function public.is_reserved_visitor_name(text) to anon, authenticated;

-- 访客留言：原有长度检查 + 署名保护。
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

-- 日志 / 留言下的评论：原有目标存在性检查 + 署名保护。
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

-- 访客投稿照片：只约束 visitor 类型；站长自己的 owner 照片不受影响。
drop policy if exists "photography visitor insert pending" on public.photography_photos;
create policy "photography visitor insert pending"
  on public.photography_photos
  for insert
  to anon, authenticated
  with check (
    kind = 'visitor'
    and status = 'pending'
    and album_id is null
    and storage_bucket = 'photography-pending'
    and storage_path like 'visitors/%'
    and not public.is_reserved_visitor_name(credit_name)
  );

commit;

notify pgrst, 'reload schema';
