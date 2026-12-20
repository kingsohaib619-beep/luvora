-- Luvora feed and inbox loading optimizations (2026-12-20)
-- Keep story feed data in one authenticated, RLS-respecting database request.

create or replace function public.get_story_feed()
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  with visible_stories as materialized (
    select
      s.id, s.user_id, s.media_path, s.media_type, s.caption,
      s.music_source, s.music_path, s.music_preview_url,
      s.music_title, s.music_artist, s.music_artwork_url,
      s.music_start_seconds, s.created_at, s.expires_at
    from public.stories s
    where auth.uid() is not null
      and s.expires_at > now()
    order by s.created_at desc
    limit 200
  ),
  people_ids as (
    select auth.uid() as id
    where auth.uid() is not null
    union
    select f.following_id
    from public.follows f
    where f.follower_id = auth.uid()
      and f.status = 'accepted'
    union
    select distinct s.user_id
    from visible_stories s
  ),
  people as (
    select
      p.id, p.username, p.display_name, p.avatar_url, p.gender,
      p.verified, p.is_admin, p.is_private
    from public.public_profiles p
    join people_ids ids on ids.id = p.id
  )
  select jsonb_build_object(
    'profile', coalesce(
      (select to_jsonb(p) from people p where p.id = auth.uid()),
      'null'::jsonb
    ),
    'people', coalesce(
      (select jsonb_agg(to_jsonb(p)) from people p),
      '[]'::jsonb
    ),
    'stories', coalesce(
      (select jsonb_agg(to_jsonb(s) order by s.created_at desc) from visible_stories s),
      '[]'::jsonb
    )
  );
$$;

revoke all on function public.get_story_feed() from public, anon;
grant execute on function public.get_story_feed() to authenticated;

-- Speeds up unread counts in the inbox without indexing already-read messages.
create index if not exists direct_messages_unread_recipient_sender_idx
  on public.direct_messages (recipient_id, sender_id, created_at desc)
  where read_at is null and deleted_at is null;
