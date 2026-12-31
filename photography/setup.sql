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

-- 访客署名保护：不允许访客使用站长的名字或别名投稿。
-- 与根目录 visitor-name-guard.sql 中的函数保持一致。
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
    and not public.is_reserved_visitor_name(credit_name)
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

-- ============================================================================
-- 相册与私密相册升级（2026-12）
-- ----------------------------------------------------------------------------
-- 站长可以新建/编辑/删除相册，并给相册设置公开/私密。
-- 私密相册的密码使用 bcrypt 哈希保存；访客输入正确密码后会得到一个两小时的
-- 临时访问记录（需要 Supabase Authentication 里启用 Anonymous Sign-Ins）。
-- 照片文件不再放进公开桶，而是放进私有桶 photography-albums，由 RLS 和临时
-- 访问记录控制下载；公开相册的访客可以正常读取。
-- ============================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.photography_albums (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 60),
  description text check (description is null or char_length(btrim(description)) <= 300),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  password_hash text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint photography_albums_password_state check (
    (visibility = 'private' and password_hash is not null)
    or (visibility = 'public' and password_hash is null)
  )
);

alter table public.photography_photos
  add column if not exists album_id uuid references public.photography_albums(id) on delete cascade;

insert into public.photography_albums (id, title, description, visibility, sort_order)
values (
  '10000000-0000-4000-8000-000000000001',
  '我的镜头',
  '默认相册，可以改名，也可以继续新建更多相册。',
  'public',
  0
)
on conflict (id) do nothing;

update public.photography_photos
set album_id = '10000000-0000-4000-8000-000000000001'
where kind = 'owner' and album_id is null;

-- 相册读取：标题、说明和公开/私密状态公开；密码哈希不允许通过 API 读取。
revoke all on table public.photography_albums from public, anon, authenticated;
grant select (id, title, description, visibility, sort_order, created_at, updated_at)
  on table public.photography_albums to anon, authenticated;

alter table public.photography_albums enable row level security;

drop policy if exists "photography albums public read" on public.photography_albums;
create policy "photography albums public read"
  on public.photography_albums
  for select
  to anon, authenticated
  using (true);

-- 私密相册的临时访问记录：只有 security definer 函数可以读写。
create table if not exists public.photo_album_access (
  album_id uuid not null references public.photography_albums(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  granted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (album_id, user_id)
);

revoke all on table public.photo_album_access from public, anon, authenticated;
alter table public.photo_album_access enable row level security;

create or replace function public.photo_album_has_access(p_album_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.photo_album_access a
    where a.album_id = p_album_id
      and a.user_id = auth.uid()
      and a.expires_at > now()
  )
$$;

revoke all on function public.photo_album_has_access(uuid) from public;
grant execute on function public.photo_album_has_access(uuid) to anon, authenticated;

create or replace function public.photo_album_unlock(p_album_id uuid, p_password text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_hash text;
  v_user uuid := auth.uid();
begin
  if v_user is null then
    return false;
  end if;

  select a.password_hash
  into v_hash
  from public.photography_albums a
  where a.id = p_album_id
    and a.visibility = 'private';

  if v_hash is null then
    return false;
  end if;

  if extensions.crypt(coalesce(p_password, ''), v_hash) = v_hash then
    insert into public.photo_album_access (album_id, user_id, granted_at, expires_at)
    values (p_album_id, v_user, now(), now() + interval '2 hours')
    on conflict (album_id, user_id) do update
      set granted_at = now(), expires_at = excluded.expires_at;
    return true;
  end if;

  perform pg_sleep(0.25);
  return false;
end;
$$;

revoke all on function public.photo_album_unlock(uuid, text) from public;
grant execute on function public.photo_album_unlock(uuid, text) to authenticated;

create or replace function public.photo_album_create(
  p_title text,
  p_description text,
  p_visibility text,
  p_password text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_title text := btrim(coalesce(p_title, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_visibility text := coalesce(nullif(p_visibility, ''), 'public');
  v_hash text := null;
  v_id uuid;
begin
  if not public.is_photo_owner() then
    raise exception using errcode = '42501', message = '只有站长可以新建相册。';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception '相册名需为 1–60 个字。';
  end if;
  if v_description is not null and char_length(v_description) > 300 then
    raise exception '相册说明最多 300 个字。';
  end if;
  if v_visibility not in ('public', 'private') then
    raise exception '相册可见性无效。';
  end if;
  if v_visibility = 'private' then
    if p_password is null or char_length(p_password) < 4 or char_length(p_password) > 72 then
      raise exception '私密相册密码需为 4–72 位。';
    end if;
    v_hash := extensions.crypt(p_password, extensions.gen_salt('bf', 10));
  end if;

  insert into public.photography_albums (title, description, visibility, password_hash, sort_order)
  values (
    v_title,
    v_description,
    v_visibility,
    v_hash,
    (select coalesce(max(a.sort_order), -1) + 1 from public.photography_albums a)
  )
  returning id into v_id;

  return v_id;
end;
$$;

revoke all on function public.photo_album_create(text, text, text, text) from public;
grant execute on function public.photo_album_create(text, text, text, text) to authenticated;

create or replace function public.photo_album_update(
  p_album_id uuid,
  p_title text,
  p_description text,
  p_visibility text,
  p_password text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_existing public.photography_albums%rowtype;
  v_title text := btrim(coalesce(p_title, ''));
  v_description text := nullif(btrim(coalesce(p_description, '')), '');
  v_visibility text := coalesce(nullif(p_visibility, ''), 'public');
  v_password text := nullif(p_password, '');
  v_new_hash text;
begin
  if not public.is_photo_owner() then
    raise exception using errcode = '42501', message = '只有站长可以修改相册。';
  end if;
  if char_length(v_title) < 1 or char_length(v_title) > 60 then
    raise exception '相册名需为 1–60 个字。';
  end if;
  if v_description is not null and char_length(v_description) > 300 then
    raise exception '相册说明最多 300 个字。';
  end if;
  if v_visibility not in ('public', 'private') then
    raise exception '相册可见性无效。';
  end if;

  select * into v_existing
  from public.photography_albums a
  where a.id = p_album_id
  for update;

  if not found then
    raise exception '相册不存在。';
  end if;

  if v_visibility = 'private' then
    if exists (
      select 1
      from public.photography_photos p
      where p.album_id = p_album_id
        and p.storage_bucket = 'photography-public'
    ) then
      raise exception '这个相册里还有旧存储的公开照片，请先迁移旧照片再设为私密。';
    end if;
    if v_password is not null then
      if char_length(v_password) < 4 or char_length(v_password) > 72 then
        raise exception '私密相册密码需为 4–72 位。';
      end if;
      v_new_hash := extensions.crypt(v_password, extensions.gen_salt('bf', 10));
    else
      v_new_hash := v_existing.password_hash;
      if v_new_hash is null then
        raise exception '私密相册需要设置密码。';
      end if;
    end if;
  else
    v_new_hash := null;
  end if;

  update public.photography_albums
  set
    title = v_title,
    description = v_description,
    visibility = v_visibility,
    password_hash = v_new_hash,
    updated_at = now()
  where id = p_album_id;

  if v_visibility = 'public' or v_new_hash is distinct from v_existing.password_hash then
    delete from public.photo_album_access where album_id = p_album_id;
  end if;
end;
$$;

revoke all on function public.photo_album_update(uuid, text, text, text, text) from public;
grant execute on function public.photo_album_update(uuid, text, text, text, text) to authenticated;

create or replace function public.photo_album_delete(p_album_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_photo_owner() then
    raise exception using errcode = '42501', message = '只有站长可以删除相册。';
  end if;
  delete from public.photography_albums where id = p_album_id;
end;
$$;

revoke all on function public.photo_album_delete(uuid) from public;
grant execute on function public.photo_album_delete(uuid) to authenticated;

-- 相册照片的约束：保留旧版 photography-public/owner 照片的兼容性，
-- 新站长相册照片必须进入私有桶 photography-albums。
alter table public.photography_photos drop constraint if exists photography_photos_layout;
alter table public.photography_photos add constraint photography_photos_layout check (
  (
    kind = 'owner'
    and status = 'approved'
    and (
      (
        storage_bucket = 'photography-public'
        and storage_path like 'owner/%'
      )
      or (
        storage_bucket = 'photography-albums'
        and album_id is not null
        and storage_path like '%/%'
      )
    )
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
);

alter table public.photography_photos drop constraint if exists photography_photos_album_kind;
alter table public.photography_photos add constraint photography_photos_album_kind check (
  (kind = 'owner' and album_id is not null)
  or (kind = 'visitor' and album_id is null)
);

create index if not exists photography_photos_album_idx
  on public.photography_photos (album_id, status, taken_date desc, created_at desc);

-- 公开读取：访客投稿仍可读；站长照片必须属于公开相册，或访客已解锁私密相册。
drop policy if exists "photography public read approved" on public.photography_photos;
create policy "photography public read approved"
  on public.photography_photos
  for select
  to anon, authenticated
  using (
    status = 'approved'
    and (
      (kind = 'visitor' and album_id is null)
      or (
        kind = 'owner'
        and album_id is not null
        and (
          exists (
            select 1
            from public.photography_albums a
            where a.id = photography_photos.album_id
              and a.visibility = 'public'
          )
          or public.photo_album_has_access(photography_photos.album_id)
        )
      )
    )
  );

-- 站长新上传：照片必须指定相册，文件进入私有相册桶的 <album_id>/ 目录。
drop policy if exists "photography owner insert own" on public.photography_photos;
create policy "photography owner insert own"
  on public.photography_photos
  for insert
  to authenticated
  with check (
    public.is_photo_owner()
    and kind = 'owner'
    and status = 'approved'
    and album_id is not null
    and storage_bucket = 'photography-albums'
    and storage_path like album_id::text || '/%'
  );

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

-- 新的私有相册桶：公开相册可读，私密相册要有临时访问记录；只有站长可写。
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'photography-albums',
  'photography-albums',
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

drop policy if exists "photography album objects read" on storage.objects;
create policy "photography album objects read"
  on storage.objects
  for select
  to anon, authenticated
  using (
    bucket_id = 'photography-albums'
    and (
      public.is_photo_owner()
      or exists (
        select 1
        from public.photography_albums a
        where a.id::text = split_part(name, '/', 1)
          and (
            a.visibility = 'public'
            or public.photo_album_has_access(a.id)
          )
      )
    )
  );

drop policy if exists "photography owner album upload" on storage.objects;
create policy "photography owner album upload"
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'photography-albums'
    and public.is_photo_owner()
    and name like '%/%'
    and exists (
      select 1
      from public.photography_albums a
      where a.id::text = split_part(name, '/', 1)
    )
  );

drop policy if exists "photography owner album update" on storage.objects;
create policy "photography owner album update"
  on storage.objects
  for update
  to authenticated
  using (
    bucket_id = 'photography-albums'
    and public.is_photo_owner()
  )
  with check (
    bucket_id = 'photography-albums'
    and public.is_photo_owner()
  );

drop policy if exists "photography owner album delete" on storage.objects;
create policy "photography owner album delete"
  on storage.objects
  for delete
  to authenticated
  using (
    bucket_id = 'photography-albums'
    and public.is_photo_owner()
  );

-- 让 Supabase API 马上识别新增的表、函数和策略。
notify pgrst, 'reload schema';
