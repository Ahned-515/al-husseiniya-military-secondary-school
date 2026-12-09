-- School portal database foundation.
-- Run this script in the SQL Editor of a NEW Supabase project created for the school.
-- Never expose the service_role key in browser code.

create extension if not exists pgcrypto;

create table if not exists public.school_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 160),
  body text not null check (char_length(body) between 1 and 5000),
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists school_news_published_created_idx
  on public.school_news (is_published, created_at desc);

alter table public.school_news enable row level security;

drop policy if exists "Anyone can read published school news" on public.school_news;
drop policy if exists "Admins can read all school news" on public.school_news;
drop policy if exists "Read published news or admin news" on public.school_news;
create policy "Read published news or admin news"
  on public.school_news for select to anon, authenticated
  using (
    is_published = true
    or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can insert school news" on public.school_news;
create policy "Admins can insert school news"
  on public.school_news for insert to authenticated
  with check (
    ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
    and created_by = auth.uid()
  );

drop policy if exists "Admins can update school news" on public.school_news;
create policy "Admins can update school news"
  on public.school_news for update to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete school news" on public.school_news;
create policy "Admins can delete school news"
  on public.school_news for delete to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

-- Important:
-- Create administrator users in Supabase Authentication.
-- Grant app_metadata.role = 'admin' only from a trusted server using the Supabase Admin API.
-- Never grant admin rights from user-editable metadata or from browser JavaScript.
-- Additional school tables (gallery, timetable, complaints, student accounts, results)
-- will be added with separate row-level security policies before those features go live.


-- School photo gallery and public media bucket.
create table if not exists public.school_gallery (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 1 and 160),
  caption text not null default '' check (char_length(caption) <= 1000),
  storage_path text not null unique,
  is_published boolean not null default false,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists school_gallery_published_created_idx
  on public.school_gallery (is_published, created_at desc);

alter table public.school_gallery enable row level security;
grant select, insert, update, delete on public.school_gallery to anon, authenticated;

drop policy if exists "Public can read published school gallery" on public.school_gallery;
drop policy if exists "Admins can read all school gallery" on public.school_gallery;
drop policy if exists "Public and admins can read school gallery" on public.school_gallery;
create policy "Public and admins can read school gallery"
  on public.school_gallery for select to anon, authenticated
  using (
    is_published = true
    or (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can insert school gallery" on public.school_gallery;
create policy "Admins can insert school gallery"
  on public.school_gallery for insert to authenticated
  with check (
    (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
    and created_by = (select auth.uid())
  );

drop policy if exists "Admins can update school gallery" on public.school_gallery;
create policy "Admins can update school gallery"
  on public.school_gallery for update to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin')
  with check ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can delete school gallery" on public.school_gallery;
create policy "Admins can delete school gallery"
  on public.school_gallery for delete to authenticated
  using ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('school-gallery', 'school-gallery', true, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Admins can upload school gallery files" on storage.objects;
create policy "Admins can upload school gallery files"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'school-gallery'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "Admins can delete school gallery files" on storage.objects;
create policy "Admins can delete school gallery files"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'school-gallery'
    and (select auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
  );
