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
create policy "Anyone can read published school news"
  on public.school_news for select
  using (is_published = true);

drop policy if exists "Admins can read all school news" on public.school_news;
create policy "Admins can read all school news"
  on public.school_news for select to authenticated
  using ((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin');

drop policy if exists "Admins can insert school news" on public.school_news;
create policy "Admins can insert school news"
  on public.school_news for insert to authenticated
  with check (
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'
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
