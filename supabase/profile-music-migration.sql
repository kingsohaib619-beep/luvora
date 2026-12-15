-- Luvora profile music + safe public profile lookup migration
-- Run once in Supabase SQL Editor.

alter table public.profiles
  add column if not exists username text,
  add column if not exists display_name text,
  add column if not exists bio text,
  add column if not exists avatar_url text,
  add column if not exists gender text,
  add column if not exists cover_url text,
  add column if not exists verified boolean not null default false,
  add column if not exists profile_music_url text,
  add column if not exists profile_music_title text;

create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null and username <> '';

-- A signed-in user may update only their own profile.
drop policy if exists "profiles update own" on public.profiles;
create policy "profiles update own"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- Expose only fields intended for public profile pages.
-- The view owner can read the underlying row despite the private base-table RLS policy;
-- email, role, and account identifiers are deliberately excluded.
create or replace view public.public_profiles
with (security_barrier = true) as
select username, display_name, bio, avatar_url, gender, cover_url,
       verified, profile_music_url, profile_music_title
from public.profiles
where username is not null and username <> '';

grant select on public.public_profiles to authenticated;

-- Permit the supported profile-audio formats in the existing public media bucket.
update storage.buckets
set allowed_mime_types = array[
  'image/jpeg','image/png','image/webp','image/gif',
  'video/mp4','video/webm',
  'audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/x-wav'
]
where id = 'gift-media';
