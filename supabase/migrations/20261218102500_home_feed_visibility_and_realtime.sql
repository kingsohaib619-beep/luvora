-- Home News Feed visibility and realtime support.
-- Keep post visibility aligned with profile privacy and block relationships.

drop policy if exists "users read own block relations" on public.profile_blocks;
create policy "users read own block relations"
on public.profile_blocks
for select
to authenticated
using (blocker_id = (select auth.uid()) or blocked_id = (select auth.uid()));

drop policy if exists "read visible profile posts" on public.posts;

create policy "read visible profile posts"
on public.posts
for select
to authenticated
using (
  author_id = (select auth.uid())
  or (
    not exists (
      select 1 from public.profile_blocks b
      where
        (b.blocker_id = (select auth.uid()) and b.blocked_id = posts.author_id)
        or
        (b.blocker_id = posts.author_id and b.blocked_id = (select auth.uid()))
    )
    and (
      exists (
        select 1 from public.profiles p
        where p.id = posts.author_id and not p.is_private
      )
      or exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid())
          and f.following_id = posts.author_id
          and f.status = 'accepted'
      )
    )
  )
);

alter publication supabase_realtime add table public.posts;
alter publication supabase_realtime add table public.post_likes;
alter publication supabase_realtime add table public.post_reactions;
alter publication supabase_realtime add table public.post_comments;
alter publication supabase_realtime add table public.post_shares;
