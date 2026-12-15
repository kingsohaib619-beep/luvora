-- Luvora administrator gold badge
-- Run this once in Supabase SQL Editor after the code deploys.
-- Exposes only a boolean admin marker in the public profile view, never the role itself.
create or replace view public.public_profiles
with (security_barrier = true) as
select username, display_name, bio, avatar_url, gender, cover_url,
       verified, (role = 'admin') as is_admin,
       profile_music_url, profile_music_title
from public.profiles
where username is not null and username <> '';

grant select on public.public_profiles to authenticated;
