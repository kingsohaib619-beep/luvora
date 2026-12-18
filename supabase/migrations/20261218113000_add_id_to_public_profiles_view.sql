create or replace view public.public_profiles as
select
  username,
  display_name,
  case
    when not is_private
      or id = auth.uid()
      or exists (
        select 1
        from public.follows f
        where f.follower_id = auth.uid()
          and f.following_id = p.id
          and f.status = 'accepted'
      )
    then bio
    else null::text
  end as bio,
  avatar_url,
  gender,
  case
    when not is_private
      or id = auth.uid()
      or exists (
        select 1
        from public.follows f
        where f.follower_id = auth.uid()
          and f.following_id = p.id
          and f.status = 'accepted'
      )
    then cover_url
    else null::text
  end as cover_url,
  verified,
  case
    when not is_private
      or id = auth.uid()
      or exists (
        select 1
        from public.follows f
        where f.follower_id = auth.uid()
          and f.following_id = p.id
          and f.status = 'accepted'
      )
    then profile_music_url
    else null::text
  end as profile_music_url,
  case
    when not is_private
      or id = auth.uid()
      or exists (
        select 1
        from public.follows f
        where f.follower_id = auth.uid()
          and f.following_id = p.id
          and f.status = 'accepted'
      )
    then profile_music_title
    else null::text
  end as profile_music_title,
  public.is_admin() as is_admin,
  is_private,
  id
from public.profiles p
where username is not null and username <> '';