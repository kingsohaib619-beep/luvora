-- Allow the author of a post to moderate comments on that post.
-- Comment authors can still delete only their own comments.
drop policy if exists "post owners delete comments" on public.post_comments;
create policy "post owners delete comments" on public.post_comments
for delete to authenticated
using (
 user_id = auth.uid()
 or exists (
  select 1 from public.posts p
  where p.id = post_comments.post_id
    and p.author_id = auth.uid()
 )
);
