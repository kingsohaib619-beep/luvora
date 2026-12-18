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

do $
declare
  t text;
begin
  foreach t in array array['posts','post_likes','post_reactions','post_comments','post_shares']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $;
