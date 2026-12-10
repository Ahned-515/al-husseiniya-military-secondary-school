-- Run once in Supabase SQL Editor to enable student union photos and videos.
alter table public.school_gallery
  add column if not exists media_type text not null default 'image'
  check (media_type in ('image','video'));

update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm'],
    file_size_limit = 104857600
where id = 'school-gallery';

drop policy if exists "Public can read published gallery media files" on storage.objects;
create policy "Public can read published gallery media files"
on storage.objects for select to anon, authenticated
using (
  bucket_id = 'school-gallery'
  and exists (
    select 1 from public.school_gallery g
    where g.storage_path = name and g.is_published = true
  )
);
