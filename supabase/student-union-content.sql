-- Student Union content: dedicated news, initiatives, photos and videos.
create table if not exists public.school_union_posts (
  id uuid primary key default gen_random_uuid(),
  post_type text not null check (post_type in ('news','initiative')),
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.school_union_posts enable row level security;
revoke all on public.school_union_posts from anon, authenticated;
grant select on public.school_union_posts to anon, authenticated;
grant insert, update, delete on public.school_union_posts to authenticated;
drop policy if exists "Read published union posts or admin" on public.school_union_posts;
create policy "Read published union posts or admin" on public.school_union_posts for select to anon,authenticated
using (is_published or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Union admins manage posts" on public.school_union_posts;
create policy "Union admins manage posts" on public.school_union_posts for all to authenticated
using ((select auth.jwt()->'app_metadata'->>'role')='admin')
with check ((select auth.jwt()->'app_metadata'->>'role')='admin');

create table if not exists public.school_union_media (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  caption text not null default '' check (char_length(caption)<=1000),
  media_type text not null check (media_type in ('image','video')),
  storage_path text not null unique,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.school_union_media enable row level security;
revoke all on public.school_union_media from anon, authenticated;
grant select on public.school_union_media to anon, authenticated;
grant insert, update, delete on public.school_union_media to authenticated;
drop policy if exists "Read published union media or admin" on public.school_union_media;
create policy "Read published union media or admin" on public.school_union_media for select to anon,authenticated
using (is_published or (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Union admins manage media" on public.school_union_media;
create policy "Union admins manage media" on public.school_union_media for all to authenticated
using ((select auth.jwt()->'app_metadata'->>'role')='admin')
with check ((select auth.jwt()->'app_metadata'->>'role')='admin');

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('school-union-media','school-union-media',true,104857600,
array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'])
on conflict(id) do update set public=true,file_size_limit=104857600,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Union admins upload media" on storage.objects;
create policy "Union admins upload media" on storage.objects for insert to authenticated
with check (bucket_id='school-union-media' and (select auth.jwt()->'app_metadata'->>'role')='admin');
drop policy if exists "Union admins delete media" on storage.objects;
create policy "Union admins delete media" on storage.objects for delete to authenticated
using (bucket_id='school-union-media' and (select auth.jwt()->'app_metadata'->>'role')='admin');
