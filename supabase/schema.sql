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
    and created_by = (select auth.uid())
  );

drop policy if exists "Admins can update school news" on public.school_news;
create policy "Admins can update school news"
  on public.school_news for update to authenticated
  using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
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
revoke all on public.school_gallery from anon, authenticated;
grant select on public.school_gallery to anon, authenticated;
grant insert, update, delete on public.school_gallery to authenticated;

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
values ('school-gallery', 'school-gallery', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif'])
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


-- Additional school portal modules: profiles, complaints, guardian links,
-- timetable, calendar, library, results, content management and settings.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '',
  phone text not null default '',
  role text not null default 'student' check (role in ('student','guardian','teacher')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  grade text not null default '',
  class_name text not null default '',
  seat_number text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.user_profiles enable row level security;
revoke all on public.user_profiles from anon, authenticated;
grant select, update on public.user_profiles to authenticated;
drop policy if exists "Users read own profile or admins read all" on public.user_profiles;
create policy "Users read own profile or admins read all" on public.user_profiles
for select to authenticated using (id = (select auth.uid()) or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');
drop policy if exists "Admins manage profiles" on public.user_profiles;
create policy "Admins manage profiles" on public.user_profiles
for update to authenticated using (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin')
with check (((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin');

create or replace function private.handle_new_school_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'requested_role', 'student');
  if requested_role not in ('student','guardian','teacher') then requested_role := 'student'; end if;
  insert into public.user_profiles (id,display_name,phone,role,status,grade,class_name,seat_number)
  values (new.id,coalesce(new.raw_user_meta_data ->> 'display_name',''),
    coalesce(new.raw_user_meta_data ->> 'phone',''),requested_role,'pending',
    coalesce(new.raw_user_meta_data ->> 'grade',''),coalesce(new.raw_user_meta_data ->> 'class_name',''),
    coalesce(new.raw_user_meta_data ->> 'seat_number',''))
  on conflict (id) do nothing;
  return new;
end;
$$;
revoke all on function private.handle_new_school_user() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_school_profile on auth.users;
create trigger on_auth_user_created_school_profile after insert on auth.users
for each row execute function private.handle_new_school_user();

create table if not exists public.guardian_student_links (
  id uuid primary key default gen_random_uuid(),
  guardian_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  relationship text not null default '',
  created_at timestamptz not null default now(),
  unique (guardian_id,student_id),
  check (guardian_id <> student_id)
);
alter table public.guardian_student_links enable row level security;
revoke all on public.guardian_student_links from anon, authenticated;
grant select, insert, update, delete on public.guardian_student_links to authenticated;
drop policy if exists "Guardians and linked students read link" on public.guardian_student_links;
create policy "Guardians and linked students read link" on public.guardian_student_links
for select to authenticated using (guardian_id=(select auth.uid()) or student_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Approved guardians request student link" on public.guardian_student_links;
create policy "Approved guardians request student link" on public.guardian_student_links
for insert to authenticated with check (guardian_id=(select auth.uid()) and exists (
  select 1 from public.user_profiles p where p.id=(select auth.uid()) and p.role='guardian' and p.status='approved'
));
drop policy if exists "Admins review guardian links" on public.guardian_student_links;
create policy "Admins review guardian links" on public.guardian_student_links
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins remove guardian links" on public.guardian_student_links;
create policy "Admins remove guardian links" on public.guardian_student_links
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_complaints (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null references auth.users(id) on delete cascade,
  related_student_id uuid references auth.users(id) on delete set null,
  category text not null default 'اقتراح',
  subject text not null check (char_length(subject) between 3 and 180),
  message text not null check (char_length(message) between 5 and 5000),
  status text not null default 'new' check (status in ('new','in_progress','resolved','closed')),
  admin_reply text not null default '',
  replied_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
alter table public.school_complaints enable row level security;
revoke all on public.school_complaints from anon, authenticated;
grant select, insert, update on public.school_complaints to authenticated;
drop policy if exists "Users read own complaints admins read all" on public.school_complaints;
create policy "Users read own complaints admins read all" on public.school_complaints
for select to authenticated using (submitted_by=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Approved users submit complaints" on public.school_complaints;
create policy "Approved users submit complaints" on public.school_complaints
for insert to authenticated with check (
  submitted_by=(select auth.uid())
  and exists (select 1 from public.user_profiles p where p.id=(select auth.uid()) and p.status='approved')
  and (related_student_id is null or related_student_id=(select auth.uid()) or exists (
    select 1 from public.guardian_student_links gl where gl.guardian_id=(select auth.uid())
    and gl.student_id=related_student_id and gl.status='approved'
  ))
);
drop policy if exists "Admins respond to complaints" on public.school_complaints;
create policy "Admins respond to complaints" on public.school_complaints
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_timetable (
  id uuid primary key default gen_random_uuid(), stage text not null default '', grade text not null default '',
  class_name text not null default '', weekday smallint not null check (weekday between 0 and 6),
  period_number smallint not null check (period_number between 1 and 12), subject text not null,
  teacher_name text not null default '', starts_at time, ends_at time,
  is_published boolean not null default false, created_at timestamptz not null default now()
);
alter table public.school_timetable enable row level security;
revoke all on public.school_timetable from anon, authenticated;
grant select on public.school_timetable to anon, authenticated;
grant insert, update, delete on public.school_timetable to authenticated;
drop policy if exists "Public reads published timetable admins read all" on public.school_timetable;
create policy "Public reads published timetable admins read all" on public.school_timetable
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage timetable" on public.school_timetable;
create policy "Admins manage timetable" on public.school_timetable
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null default 'activity' check (event_type in ('exam','activity','meeting','holiday','other')),
  title text not null check (char_length(title) between 3 and 180),
  description text not null default '', starts_at timestamptz, ends_at timestamptz,
  location text not null default '', external_url text not null default '',
  is_published boolean not null default false, created_at timestamptz not null default now()
);
alter table public.school_events enable row level security;
revoke all on public.school_events from anon, authenticated;
grant select on public.school_events to anon, authenticated;
grant insert, update, delete on public.school_events to authenticated;
drop policy if exists "Public reads published events admins read all" on public.school_events;
create policy "Public reads published events admins read all" on public.school_events
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage events" on public.school_events;
create policy "Admins manage events" on public.school_events
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_library (
  id uuid primary key default gen_random_uuid(), title text not null check (char_length(title) between 2 and 180),
  description text not null default '', subject text not null default '', stage text not null default '',
  grade text not null default '', track text not null default '',
  resource_type text not null default 'link' check (resource_type in ('link','pdf','document','video')),
  resource_url text not null default '', storage_path text not null default '',
  is_published boolean not null default false, created_at timestamptz not null default now(),
  check (resource_url='' or resource_url ~ '^https?://')
);
alter table public.school_library enable row level security;
revoke all on public.school_library from anon, authenticated;
grant select on public.school_library to anon, authenticated;
grant insert, update, delete on public.school_library to authenticated;
drop policy if exists "Public reads published library admins read all" on public.school_library;
create policy "Public reads published library admins read all" on public.school_library
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage library" on public.school_library;
create policy "Admins manage library" on public.school_library
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_results (
  id uuid primary key default gen_random_uuid(), student_id uuid not null references auth.users(id) on delete cascade,
  student_name text not null default '', academic_year text not null default '', grade text not null default '',
  seat_number text not null default '', total numeric(8,2), max_total numeric(8,2),
  details jsonb not null default '{}'::jsonb, is_published boolean not null default false,
  created_at timestamptz not null default now(), check (total is null or total>=0), check (max_total is null or max_total>0)
);
create index if not exists school_results_student_idx on public.school_results(student_id,academic_year);
create index if not exists school_results_public_lookup_idx on public.school_results(lower(student_name),seat_number) where is_published=true;
alter table public.school_results enable row level security;
revoke all on public.school_results from anon, authenticated;
grant select, insert, update, delete on public.school_results to authenticated;
drop policy if exists "Students guardians and admins read results" on public.school_results;
create policy "Students guardians and admins read results" on public.school_results
for select to authenticated using (
  (is_published and (student_id=(select auth.uid()) or exists (
    select 1 from public.guardian_student_links gl where gl.guardian_id=(select auth.uid())
    and gl.student_id=school_results.student_id and gl.status='approved'
  ))) or ((select auth.jwt())->'app_metadata'->>'role')='admin'
);
drop policy if exists "Admins manage results" on public.school_results;
create policy "Admins manage results" on public.school_results
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_content (
  id uuid primary key default gen_random_uuid(), slug text not null unique, title text not null,
  body text not null default '', sort_order integer not null default 0,
  is_published boolean not null default false, updated_at timestamptz not null default now()
);
alter table public.school_content enable row level security;
revoke all on public.school_content from anon, authenticated;
grant select on public.school_content to anon, authenticated;
grant insert, update, delete on public.school_content to authenticated;
drop policy if exists "Public reads published content admins read all" on public.school_content;
create policy "Public reads published content admins read all" on public.school_content
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage content" on public.school_content;
create policy "Admins manage content" on public.school_content
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_settings (
  id boolean primary key default true check (id),
  school_name text not null default 'مدرسة الحسينية الثانوية العسكرية',
  principal_name text not null default 'الأستاذ محمد علي سلامة',
  vice_principal_name text not null default 'الأستاذة نعيمة رزق',
  address text not null default 'شارع المدارس، مدينة الحسينية، محافظة الشرقية',
  official_email text not null default 'info.husseiniya.school@gmail.com',
  whatsapp text not null default '01505964788',
  facebook_url text not null default 'https://www.facebook.com/groups/thanwyabanen/',
  study_hours text not null default '7 صباحًا إلى 2 ظهرًا',
  description text not null default '', updated_at timestamptz not null default now()
);
insert into public.school_settings(id) values(true) on conflict(id) do nothing;
alter table public.school_settings enable row level security;
revoke all on public.school_settings from anon, authenticated;
grant select, update on public.school_settings to authenticated;
drop policy if exists "Public reads school settings" on public.school_settings;
create policy "Admins read school settings" on public.school_settings for select to authenticated
using (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school settings" on public.school_settings;
create policy "Admins update school settings" on public.school_settings
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_result_lookup_attempts (
  ip_hash text not null, created_at timestamptz not null default now()
);
create index if not exists school_result_lookup_attempts_ip_time_idx on public.school_result_lookup_attempts(ip_hash,created_at desc);
alter table public.school_result_lookup_attempts enable row level security;
revoke all on public.school_result_lookup_attempts from anon, authenticated;
grant select, insert, delete on public.school_result_lookup_attempts to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('school-library','school-library',true,31457280,
  array['application/pdf','image/jpeg','image/png','image/webp','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
on conflict(id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Admins upload school library files" on storage.objects;
create policy "Admins upload school library files" on storage.objects for insert to authenticated
with check (bucket_id='school-library' and ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school library files" on storage.objects;
create policy "Admins delete school library files" on storage.objects for delete to authenticated
using (bucket_id='school-library' and ((select auth.jwt())->'app_metadata'->>'role')='admin');


-- Public teacher directory and student union.
create table if not exists public.school_teachers (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 2 and 160),
  subject text not null default '',
  bio text not null default '',
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.school_teachers enable row level security;
revoke all on public.school_teachers from anon, authenticated;
grant select on public.school_teachers to anon, authenticated;
grant insert, update, delete on public.school_teachers to authenticated;
drop policy if exists "Public reads published teachers admins read all" on public.school_teachers;
create policy "Public reads published teachers admins read all" on public.school_teachers
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage teachers" on public.school_teachers;
create policy "Admins manage teachers" on public.school_teachers
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

create table if not exists public.school_student_union (
  id uuid primary key default gen_random_uuid(),
  member_name text not null default '',
  committee text not null default '',
  role_title text not null default '',
  description text not null default '',
  academic_year text not null default '',
  is_published boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.school_student_union enable row level security;
revoke all on public.school_student_union from anon, authenticated;
grant select on public.school_student_union to anon, authenticated;
grant insert, update, delete on public.school_student_union to authenticated;
drop policy if exists "Public reads published union admins read all" on public.school_student_union;
create policy "Public reads published union admins read all" on public.school_student_union
for select to anon, authenticated using (is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage student union" on public.school_student_union;
create policy "Admins manage student union" on public.school_student_union
for all to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');

-- Explicitly expose the public news and gallery tables only with RLS-protected grants.
revoke all on public.school_news from anon, authenticated;
revoke select on public.school_news from anon;
grant select (id,title,body,is_published,created_at,updated_at) on public.school_news to anon, authenticated;
grant insert, update, delete on public.school_news to authenticated;
revoke all on public.school_gallery from anon, authenticated;
grant select on public.school_gallery to anon, authenticated;
grant insert, update, delete on public.school_gallery to authenticated;

drop policy if exists "Admins can read school gallery files" on storage.objects;
create policy "Admins can read school gallery files" on storage.objects
for select to authenticated using (
  bucket_id = 'school-gallery'
  and ((select auth.jwt())->'app_metadata'->>'role') = 'admin'
);

drop policy if exists "Admins manage content" on public.school_content;
drop policy if exists "Admins insert school content" on public.school_content;
create policy "Admins insert school content" on public.school_content
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school content" on public.school_content;
create policy "Admins update school content" on public.school_content
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school content" on public.school_content;
create policy "Admins delete school content" on public.school_content
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage events" on public.school_events;
drop policy if exists "Admins insert school events" on public.school_events;
create policy "Admins insert school events" on public.school_events
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school events" on public.school_events;
create policy "Admins update school events" on public.school_events
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school events" on public.school_events;
create policy "Admins delete school events" on public.school_events
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage library" on public.school_library;
drop policy if exists "Admins insert school library" on public.school_library;
create policy "Admins insert school library" on public.school_library
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school library" on public.school_library;
create policy "Admins update school library" on public.school_library
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school library" on public.school_library;
create policy "Admins delete school library" on public.school_library
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage results" on public.school_results;
drop policy if exists "Admins insert school results" on public.school_results;
create policy "Admins insert school results" on public.school_results
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school results" on public.school_results;
create policy "Admins update school results" on public.school_results
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school results" on public.school_results;
create policy "Admins delete school results" on public.school_results
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage timetable" on public.school_timetable;
drop policy if exists "Admins insert school timetable" on public.school_timetable;
create policy "Admins insert school timetable" on public.school_timetable
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school timetable" on public.school_timetable;
create policy "Admins update school timetable" on public.school_timetable
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school timetable" on public.school_timetable;
create policy "Admins delete school timetable" on public.school_timetable
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage teachers" on public.school_teachers;
drop policy if exists "Admins insert school teachers" on public.school_teachers;
create policy "Admins insert school teachers" on public.school_teachers
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school teachers" on public.school_teachers;
create policy "Admins update school teachers" on public.school_teachers
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school teachers" on public.school_teachers;
create policy "Admins delete school teachers" on public.school_teachers
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

drop policy if exists "Admins manage student union" on public.school_student_union;
drop policy if exists "Admins insert school student union" on public.school_student_union;
create policy "Admins insert school student union" on public.school_student_union
for insert to authenticated with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins update school student union" on public.school_student_union;
create policy "Admins update school student union" on public.school_student_union
for update to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin')
with check (((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins delete school student union" on public.school_student_union;
create policy "Admins delete school student union" on public.school_student_union
for delete to authenticated using (((select auth.jwt())->'app_metadata'->>'role')='admin');

-- Server-only grants for Edge Functions. Never grant these to anon or browser users.
grant select on public.school_results, public.user_profiles, public.school_gallery to service_role;
grant select, insert on public.guardian_student_links to service_role;
grant select, insert, delete on public.school_result_lookup_attempts to service_role;

alter table public.user_profiles add column if not exists is_site_admin boolean not null default false;
grant update on public.user_profiles to service_role;

drop policy if exists "Users read own profile or admins read all" on public.user_profiles;
drop policy if exists "Users read own profile guardians read linked students admins read all" on public.user_profiles;
create policy "Users read own profile guardians read linked students admins read all"
on public.user_profiles for select to authenticated using (
  id = (select auth.uid())
  or ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  or exists (
    select 1 from public.guardian_student_links gl
    where gl.guardian_id = (select auth.uid())
      and gl.student_id = user_profiles.id
      and gl.status = 'approved'
  )
);

alter table public.school_results alter column student_id drop not null;


-- Student-facing resources and school service requests added 2026-12.
create table if not exists public.school_homework (
 id uuid primary key default gen_random_uuid(), title text not null, description text not null default '',
 subject text not null default '', grade text not null default '', class_name text not null default '',
 due_at timestamptz, resource_url text not null default '', is_published boolean not null default false,
 created_at timestamptz not null default now(), check(resource_url='' or resource_url ~ '^https?://'));
alter table public.school_homework enable row level security;
revoke all on public.school_homework from anon,authenticated; grant select on public.school_homework to anon,authenticated; grant insert,update,delete on public.school_homework to authenticated;
create policy "Public reads published homework" on public.school_homework for select to anon,authenticated using(is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins insert homework" on public.school_homework for insert to authenticated with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins update homework" on public.school_homework for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins delete homework" on public.school_homework for delete to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin');
create table if not exists public.school_question_bank (
 id uuid primary key default gen_random_uuid(), question text not null, subject text not null default '', grade text not null default '',
 topic text not null default '', options jsonb not null default '[]'::jsonb, answer text not null default '',
 explanation text not null default '', is_published boolean not null default false, created_at timestamptz not null default now());
alter table public.school_question_bank enable row level security;
revoke all on public.school_question_bank from anon,authenticated;
grant select,insert,update,delete on public.school_question_bank to authenticated;
drop policy if exists "Public reads published questions" on public.school_question_bank;
create policy "Admins read question bank only" on public.school_question_bank for select to authenticated
using (((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins insert questions" on public.school_question_bank for insert to authenticated with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins update questions" on public.school_question_bank for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins delete questions" on public.school_question_bank for delete to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin');
create table if not exists public.school_honors (
 id uuid primary key default gen_random_uuid(), student_name text not null, grade text not null default '', achievement text not null default '',
 academic_year text not null default '', sort_order integer not null default 0, is_published boolean not null default false, created_at timestamptz not null default now());
alter table public.school_honors enable row level security;
revoke all on public.school_honors from anon,authenticated; grant select on public.school_honors to anon,authenticated; grant insert,update,delete on public.school_honors to authenticated;
create policy "Public reads published honors" on public.school_honors for select to anon,authenticated using(is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins insert honors" on public.school_honors for insert to authenticated with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins update honors" on public.school_honors for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "Admins delete honors" on public.school_honors for delete to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin');
create table if not exists public.school_service_requests (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references auth.users(id) on delete cascade,
 request_type text not null, subject text not null, details text not null default '',
 status text not null default 'pending' check(status in ('pending','in_progress','completed','rejected')),
 admin_reply text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now());
alter table public.school_service_requests enable row level security;
revoke all on public.school_service_requests from anon,authenticated; grant select,insert,update on public.school_service_requests to authenticated;
create policy "Users read own service requests admins read all" on public.school_service_requests for select to authenticated using(user_id=(select auth.uid()) or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Users create own service requests" on public.school_service_requests;
create policy "Approved users create service requests" on public.school_service_requests for insert to authenticated with check(
  user_id=(select auth.uid())
  and exists (select 1 from public.user_profiles p where p.id=(select auth.uid()) and p.status='approved')
);
create policy "Admins update service requests" on public.school_service_requests for update to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');

-- Editable school branding images managed from the admin settings panel.
alter table public.school_settings add column if not exists logo_url text not null default '';
alter table public.school_settings add column if not exists hero_image_url text not null default '';
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('school-branding','school-branding',true,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "School branding admin read" on storage.objects;
drop policy if exists "School branding admin upload" on storage.objects;
drop policy if exists "School branding admin update" on storage.objects;
drop policy if exists "School branding admin delete" on storage.objects;
create policy "School branding admin read" on storage.objects for select to authenticated using (bucket_id='school-branding' and ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "School branding admin upload" on storage.objects for insert to authenticated with check (bucket_id='school-branding' and ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "School branding admin update" on storage.objects for update to authenticated using (bucket_id='school-branding' and ((select auth.jwt())->'app_metadata'->>'role')='admin') with check (bucket_id='school-branding' and ((select auth.jwt())->'app_metadata'->>'role')='admin');
create policy "School branding admin delete" on storage.objects for delete to authenticated using (bucket_id='school-branding' and ((select auth.jwt())->'app_metadata'->>'role')='admin');

-- Portraits for teachers and student union members.
alter table public.school_teachers add column if not exists image_url text not null default '';
alter table public.school_student_union add column if not exists image_url text not null default '';
\n\n-- Notifications, military activity archive and private attendance records.\n
create table if not exists public.school_notifications (id uuid primary key default gen_random_uuid(),title text not null check(char_length(title) between 2 and 180),body text not null default '',notification_type text not null default 'general' check(notification_type in ('general','exam','urgent','activity')),is_published boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.school_military_archive (id uuid primary key default gen_random_uuid(),title text not null check(char_length(title) between 2 and 180),description text not null default '',activity_date date,image_url text not null default '',is_published boolean not null default false,created_at timestamptz not null default now());
create table if not exists public.school_attendance (id uuid primary key default gen_random_uuid(),student_id uuid not null references auth.users(id) on delete cascade,attendance_date date not null default current_date,status text not null check(status in ('present','absent','late','excused')),notes text not null default '',created_by uuid references auth.users(id) on delete set null,created_at timestamptz not null default now(),unique(student_id,attendance_date));
alter table public.school_notifications enable row level security;
alter table public.school_military_archive enable row level security;
alter table public.school_attendance enable row level security;
revoke all on public.school_notifications,public.school_military_archive,public.school_attendance from anon,authenticated;
grant select on public.school_notifications,public.school_military_archive to anon,authenticated;
grant insert,update,delete on public.school_notifications,public.school_military_archive to authenticated;
grant select,insert,update,delete on public.school_attendance to authenticated;
drop policy if exists "Public published notifications" on public.school_notifications;
create policy "Public published notifications" on public.school_notifications for select to anon,authenticated using(is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage notifications" on public.school_notifications;
create policy "Admins manage notifications" on public.school_notifications for all to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Public published military archive" on public.school_military_archive;
create policy "Public published military archive" on public.school_military_archive for select to anon,authenticated using(is_published or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage military archive" on public.school_military_archive;
create policy "Admins manage military archive" on public.school_military_archive for all to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Students and linked guardians read attendance" on public.school_attendance;
create policy "Students and linked guardians read attendance" on public.school_attendance for select to authenticated using(student_id=(select auth.uid()) or exists(select 1 from public.guardian_student_links l where l.guardian_id=(select auth.uid()) and l.student_id=school_attendance.student_id and l.status='approved') or ((select auth.jwt())->'app_metadata'->>'role')='admin');
drop policy if exists "Admins manage attendance" on public.school_attendance;
create policy "Admins manage attendance" on public.school_attendance for all to authenticated using(((select auth.jwt())->'app_metadata'->>'role')='admin') with check(((select auth.jwt())->'app_metadata'->>'role')='admin');

-- Answer keys stay private. Public quiz delivery must use a separately reviewed safe endpoint.
alter table public.school_question_bank add column if not exists difficulty text not null default 'medium' check(difficulty in ('easy','medium','hard'));


-- Student union media: allow administrators to publish photos and short videos.
alter table public.school_gallery add column if not exists media_type text not null default 'image' check (media_type in ('image','video'));
update storage.buckets set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'], file_size_limit = 104857600 where id = 'school-gallery';

-- Allow public pages to request signed URLs only for published gallery media.
drop policy if exists "Public can read published gallery media files" on storage.objects;
create policy "Public can read published gallery media files" on storage.objects for select to anon, authenticated using (
  bucket_id = 'school-gallery' and exists (
    select 1 from public.school_gallery g where g.storage_path = name and g.is_published = true
  )
);


-- Safe public settings view. Create after all optional settings columns have been added.



-- Safe public settings view. Create after all optional settings columns have been added.




-- Public-safe settings mirror. Private phone and developer email are deliberately excluded.
create table if not exists public.school_public_settings (
 id boolean primary key default true check(id), school_name text not null, principal_name text not null,
 vice_principal_name text not null, address text not null, official_email text not null,
 facebook_url text not null, study_hours text not null, description text not null,
 updated_at timestamptz not null, logo_url text not null, hero_image_url text not null,
 favicon_url text not null, manager_image_url text not null, military_commander_image_url text not null,
 military_commander_name text not null, director_general_name text not null,
 director_general_image_url text not null, directorate_female_deputy_name text not null,
 directorate_female_deputy_image_url text not null, directorate_male_deputy_name text not null,
 directorate_male_deputy_image_url text not null, vice_principal_image_url text not null,
 developer_name text, developer_title text, developer_bio text, developer_image_url text,
 developer_website_url text, developer_github_url text
);
alter table public.school_public_settings enable row level security;
revoke all on public.school_public_settings from public,anon,authenticated;
grant select on public.school_public_settings to anon,authenticated;
drop policy if exists "Public reads school public settings" on public.school_public_settings;
create policy "Public reads school public settings" on public.school_public_settings
for select to anon,authenticated using(true);
insert into public.school_public_settings
select id,school_name,principal_name,vice_principal_name,address,official_email,facebook_url,
study_hours,description,updated_at,logo_url,hero_image_url,favicon_url,manager_image_url,
military_commander_image_url,military_commander_name,director_general_name,director_general_image_url,
directorate_female_deputy_name,directorate_female_deputy_image_url,directorate_male_deputy_name,
directorate_male_deputy_image_url,vice_principal_image_url,developer_name,developer_title,
developer_bio,developer_image_url,developer_website_url,developer_github_url
from public.school_settings on conflict(id) do nothing;

create or replace function private.sync_public_school_settings()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 insert into public.school_public_settings values (
  new.id,new.school_name,new.principal_name,new.vice_principal_name,new.address,new.official_email,
  new.facebook_url,new.study_hours,new.description,new.updated_at,new.logo_url,new.hero_image_url,
  new.favicon_url,new.manager_image_url,new.military_commander_image_url,new.military_commander_name,
  new.director_general_name,new.director_general_image_url,new.directorate_female_deputy_name,
  new.directorate_female_deputy_image_url,new.directorate_male_deputy_name,
  new.directorate_male_deputy_image_url,new.vice_principal_image_url,new.developer_name,
  new.developer_title,new.developer_bio,new.developer_image_url,new.developer_website_url,new.developer_github_url
 ) on conflict(id) do update set
  school_name=excluded.school_name,principal_name=excluded.principal_name,
  vice_principal_name=excluded.vice_principal_name,address=excluded.address,
  official_email=excluded.official_email,facebook_url=excluded.facebook_url,
  study_hours=excluded.study_hours,description=excluded.description,updated_at=excluded.updated_at,
  logo_url=excluded.logo_url,hero_image_url=excluded.hero_image_url,favicon_url=excluded.favicon_url,
  manager_image_url=excluded.manager_image_url,military_commander_image_url=excluded.military_commander_image_url,
  military_commander_name=excluded.military_commander_name,director_general_name=excluded.director_general_name,
  director_general_image_url=excluded.director_general_image_url,
  directorate_female_deputy_name=excluded.directorate_female_deputy_name,
  directorate_female_deputy_image_url=excluded.directorate_female_deputy_image_url,
  directorate_male_deputy_name=excluded.directorate_male_deputy_name,
  directorate_male_deputy_image_url=excluded.directorate_male_deputy_image_url,
  vice_principal_image_url=excluded.vice_principal_image_url,developer_name=excluded.developer_name,
  developer_title=excluded.developer_title,developer_bio=excluded.developer_bio,
  developer_image_url=excluded.developer_image_url,developer_website_url=excluded.developer_website_url,
  developer_github_url=excluded.developer_github_url;
 return new;
end;
$$;
revoke all on function private.sync_public_school_settings() from public,anon,authenticated;
drop trigger if exists sync_public_school_settings_after_change on public.school_settings;
create trigger sync_public_school_settings_after_change after insert or update on public.school_settings
for each row execute function private.sync_public_school_settings();


-- Rate limits for username-based sign-in endpoints. Only hashed identifiers are stored.
create table if not exists public.school_username_login_attempts (
  ip_hash text not null, identifier_hash text not null, created_at timestamptz not null default now()
);
create index if not exists school_username_login_attempts_ip_time_idx on public.school_username_login_attempts(ip_hash,created_at desc);
create index if not exists school_username_login_attempts_identifier_time_idx on public.school_username_login_attempts(identifier_hash,created_at desc);
alter table public.school_username_login_attempts enable row level security;
revoke all on public.school_username_login_attempts from public,anon,authenticated;
grant select,insert,delete on public.school_username_login_attempts to service_role;
create or replace function public.reserve_school_username_login_attempt(p_ip_hash text,p_identifier_hash text)
returns table(allowed boolean,ip_attempts integer,identifier_attempts integer)
language plpgsql security definer set search_path=''
as $$
declare v_ip integer; v_identifier integer;
begin
  if p_ip_hash is null or p_ip_hash !~ '^[0-9a-f]{64}$' or p_identifier_hash is null or p_identifier_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid login rate-limit key';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('ip:'||p_ip_hash,0));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('id:'||p_identifier_hash,0));
  select count(*)::integer into v_ip from public.school_username_login_attempts where ip_hash=p_ip_hash and created_at>=pg_catalog.now()-interval '15 minutes';
  select count(*)::integer into v_identifier from public.school_username_login_attempts where identifier_hash=p_identifier_hash and created_at>=pg_catalog.now()-interval '15 minutes';
  if v_ip>=20 or v_identifier>=8 then return query select false,v_ip,v_identifier; return; end if;
  insert into public.school_username_login_attempts(ip_hash,identifier_hash) values(p_ip_hash,p_identifier_hash);
  return query select true,v_ip+1,v_identifier+1;
end;
$$;
revoke all on function public.reserve_school_username_login_attempt(text,text) from public,anon,authenticated;
grant execute on function public.reserve_school_username_login_attempt(text,text) to service_role;
