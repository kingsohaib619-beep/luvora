-- Luvora story music: Apple Music previews and user-uploaded audio snippets.
alter table public.stories add column if not exists music_source text, add column if not exists music_path text, add column if not exists music_preview_url text, add column if not exists music_title text, add column if not exists music_artist text, add column if not exists music_artwork_url text, add column if not exists music_start_seconds integer not null default 0;
alter table public.stories drop constraint if exists stories_music_source_check;
alter table public.stories add constraint stories_music_source_check check (music_source is null or music_source in ('upload','apple'));
alter table public.stories drop constraint if exists stories_music_start_check;
alter table public.stories add constraint stories_music_start_check check (music_start_seconds between 0 and 3600);
alter table public.stories drop constraint if exists stories_music_source_data_check;
alter table public.stories add constraint stories_music_source_data_check check ((music_source is null and music_path is null and music_preview_url is null) or (music_source='upload' and music_path is not null and music_preview_url is null) or (music_source='apple' and music_preview_url is not null and music_path is null));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('luvora-stories','luvora-stories',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm','video/x-m4v','audio/mpeg','audio/mp3','audio/mp4','audio/x-m4a','audio/aac','audio/wav','audio/ogg','audio/webm']) on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "read media for visible stories" on storage.objects;
create policy "read media for visible stories" on storage.objects for select to authenticated using (bucket_id='luvora-stories' and ((storage.foldername(name))[1]=(select auth.uid())::text or exists(select 1 from public.stories s where s.media_path=name or s.music_path=name)));
