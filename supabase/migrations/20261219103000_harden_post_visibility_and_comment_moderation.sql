-- Harden post visibility and restore post-owner comment moderation.
-- This migration is safe to re-run.

create or replace function luvora_private.get_profile_posts(target_username text, tab_name text default 'posts')
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_target uuid;
  v_private boolean;
  v_can_view boolean;
  v_result jsonb;
begin
  if auth.uid() is null then
    return '[]'::jsonb;
  end if;

  if tab_name not in ('posts', 'reels', 'reposts') then
    raise exception 'Invalid posts tab';
  end if;

  select id, is_private
    into v_target, v_private
  from public.profiles
  where lower(username) = lower(trim(both '@' from target_username))
  limit 1;

  if v_target is null then
    return '[]'::jsonb;
  end if;

  -- A block in either direction hides the target profile and its content.
  if v_target <> auth.uid() and exists (
    select 1
    from public.profile_blocks b
    where (b.blocker_id = auth.uid() and b.blocked_id = v_target)
       or (b.blocker_id = v_target and b.blocked_id = auth.uid())
  ) then
    return '[]'::jsonb;
  end if;

  v_can_view := v_target = auth.uid()
    or not coalesce(v_private, false)
    or exists (
      select 1
      from public.follows f
      where f.follower_id = auth.uid()
        and f.following_id = v_target
        and f.status = 'accepted'
    );

  if not coalesce(v_can_view, false) then
    return '[]'::jsonb;
  end if;

  if tab_name = 'reposts' then
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'post_type', p.post_type,
          'content', p.content,
          'created_at', p.created_at,
          'author_username', a.username,
          'author_name', a.display_name,
          'author_avatar', a.avatar_url,
          'original_id', o.id,
          'original_type', o.post_type,
          'original_content', o.content,
          'media_url', o.media_url,
          'media_type', o.media_type,
          'original_username', oa.username,
          'original_name', oa.display_name,
          'original_avatar', oa.avatar_url
        )
        order by p.created_at desc
      ),
      '[]'::jsonb
    )
    into v_result
    from public.posts p
    join public.posts o on o.id = p.original_post_id
    join public.profiles a on a.id = p.author_id
    join public.profiles oa on oa.id = o.author_id
    where p.author_id = v_target
      and p.post_type = 'repost'
      and (
        o.author_id = auth.uid()
        or not coalesce(oa.is_private, false)
        or exists (
          select 1
          from public.follows f
          where f.follower_id = auth.uid()
            and f.following_id = o.author_id
            and f.status = 'accepted'
        )
      )
      and not exists (
        select 1
        from public.profile_blocks b
        where (b.blocker_id = auth.uid() and b.blocked_id = o.author_id)
           or (b.blocker_id = o.author_id and b.blocked_id = auth.uid())
      );
  else
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'id', p.id,
          'post_type', p.post_type,
          'content', p.content,
          'media_url', p.media_url,
          'media_type', p.media_type,
          'created_at', p.created_at,
          'author_username', a.username,
          'author_name', a.display_name,
          'author_avatar', a.avatar_url
        )
        order by p.created_at desc
      ),
      '[]'::jsonb
    )
    into v_result
    from public.posts p
    join public.profiles a on a.id = p.author_id
    where p.author_id = v_target
      and p.post_type = case when tab_name = 'reels' then 'reel' else 'post' end;
  end if;

  return v_result;
end;
$$;

-- The post author may moderate comments on their own post.
-- Comment authors may still remove their own comments; admins may moderate all.
drop policy if exists "post owners delete comments" on public.post_comments;
create policy "post owners delete comments"
on public.post_comments
for delete to authenticated
using (
  user_id = (select auth.uid())
  or public.is_admin()
  or exists (
    select 1
    from public.posts p
    where p.id = post_comments.post_id
      and p.author_id = (select auth.uid())
  )
);
