-- ============================================================================
-- ｜留下世界一帧｜摄影集 · Supabase 初始化
-- ----------------------------------------------------------------------------
-- 在 Supabase Dashboard → SQL Editor 里粘贴整段并 Run 一次即可。
-- 站长邮箱必须和 photography/config.js 里的 ownerEmail 一致。
-- 这个脚本不会删除已有数据；可以重复执行。
-- ============================================================================

-- 站长身份：只允许这个邮箱的登录用户上传站长照片、查看投稿和审核。
create or replace function public.photo_owner_email()
returns text
language sql
stable
as $$
  select 'yangxinyu20070912@qq.com'::text
$$;

create or replace function public.is_photo_owner()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = lower(public.photo_owner_email())
$$;

grant execute on function public.photo_owner_email() to anon, authenticated;
grant execute on function public.is_photo_owner() to anon, authenticated;

-- 摄影作品目录。文件本体在 storage 里，这张表只存署名、日期和存储位置。
create table if not exists public.photography_photos (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('owner', 'visitor')),
  status text not null default 'pending' check (status in ('pending', 'approved')),
  credit_name text not null check (char_length(btrim(credit_name)) between 1 and 60),
  taken_date date not null,
  title text check (title is null or char_length(btrim(title)) between 1 and 80),
  caption text check (caption is null or char_length(btrim(caption)) between 1 and 300),
  storage_bucket text not null,
  storage_path text not null,
  mime_type text,
  width integer check (width is null or width > 0),
  height integer check (height is null or height > 0),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  constraint photography_photos_unique_object unique (storage_bucket, storage_path),
  constraint photography_photos_layout check (
    (
      kind = 'owner'
      and status = 'approved'
      and storage_bucket = 'photography-public'
      and storage_path like 'owner/%'
    )
    or (
      kind = 'visitor'
      and status = 'pending'
      and storage_bucket = 'photography-pending'
      and storage_path like 'visitors/%'
    )
    or (
      kind = 'visitor'
      and status = 'approved'
      and storage_bucket = 'photography-public'
      and storage_path like 'visitors/%'
    )
  )
);

create index if not exists photography_photos_public_idx
  on public.photography_photos (status, kind, taken_date desc, created_at desc);

grant usage on schema public to anon, authenticated;
grant select on table public.photography_photos to anon, authenticated;
grant insert on table public.photography_photos to anon, authenticated;
grant update, delete on table public.photography_photos to authenticated;

alter table public.photography_photos enable row level security;

-- 公开页面只读取已通过的照片。
drop policy if exists "photography public read approved" on public.photography_photos;
create policy "photography public read approved"
  on public.photography_photos
  for select
  to anon, authenticated
  using (status = 'approved');

-- 站长可以查看全部投稿（包括待审核）。
drop policy if exists "photography owner read all" on public.photography_photos;
create policy "photography owner read all"
  on public.photography_photos
  for select
  to authenticated
  using (public.is_photo_owner());

-- 站长上传自己的照片：直接进入 owner/ 公共目录，状态为已通过。
drop policy if exists "photography owner insert own" on public.photography_photos;
create policy "photography owner insert own"
  on public.photography_photos
  for insert
  to authenticated
  with check (
    public.is_photo_owner()
    and kind = 'owner'
    and status = 'approved'
    and storage_bucket = 'photography-public'
    and storage_path like 'owner/%'
  );

-- 站长审核、移动存储位置、删除。
drop policy if exists "photography owner update all" on public.photography_photos;
create policy "photography owner update all"
  on public.photography_photos
  for update
  to authenticated
  using (public.is_photo_owner())
  with check (public.is_photo_owner());

drop policy if exists "photography owner delete all" on public.photography_photos;
create policy "photography owner delete all"
  on public.photography_photos
  for delete
  to authenticated
  using (public.is_photo_owner());

-- 访客（未登录或普通登录用户）只能新建 visitor + pending 记录。
drop policy if exists "photography visitor insert pending" on public.photography_photos;
create policy "photography visitor insert pending"
  on public.photography_photos
  for insert
  to anon, authenticated
  with check (
    kind = 'visitor'
    and status = 'pending'
    and storage_bucket = 'photography-pending'
    and storage_path like 'visitors/%'
  );

-- 两个存储桶：owner/approved visitor 公开；访客待审核区私有。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  (
    'photography-public',
    'photography-public',
    true,
    15728640,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  ),
  (
    'photography-pending',
    'photography-pending',
    false,
    15728640,
    array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
  )
on conflict (id) do update
set
  name = excluded.name,
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- 公开桶可读（页面只通过已通过的目录取图）。
drop policy if exists "photography public objects read" on storage.objects;
create policy "photography public objects read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'photography-public');

-- 访客上传：只能写入待审核桶的 visitors/ 目录。
drop policy if exists "photography visitors upload pending" on storage.objects;
create policy "photography visitors upload pending"
  on storage.objects
  for insert
  to anon, authenticated
  with check (
    bucket_id = 'photography-pending'
    and name like 'visitors/%'
  );

-- 站长可以读取/删除私有待审核桶里的文件；也可以向公开桶写 owner/ 和 visitors/。
drop policy if exists "photography owner pending read" on storage.objects;
create policy "photography owner pending read"
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'photography-pending'
    and public.is_photo_owner()
  );

drop policy if exists "photography owner pending delete" on storage.objects;
create policy "photography owner pending delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'photography-pending'
    and public.is_photo_owner()
  );

drop policy if exists "photography owner public upload" on storage.objects;
create policy "photography owner public upload"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'photography-public'
    and public.is_photo_owner()
    and (name like 'owner/%' or name like 'visitors/%')
  );

drop policy if exists "photography owner public update" on storage.objects;
create policy "photography owner public update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'photography-public'
    and public.is_photo_owner()
  )
  with check (
    bucket_id = 'photography-public'
    and public.is_photo_owner()
  );

drop policy if exists "photography owner public delete" on storage.objects;
create policy "photography owner public delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'photography-public'
    and public.is_photo_owner()
  );
