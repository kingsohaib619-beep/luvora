-- Durable reactions for post comments and replies.
-- Applied to the Luvora v2 Supabase project on 2026-12-18.

create table if not exists public.post_comment_reactions (
  id uuid primary key default gen_random_uuid(),
  comment_id uuid not null references public.post_comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  reaction_type text not null check (reaction_type in ('like', 'dislike')),
  created_at timestamptz not null default now(),
  constraint post_comment_reactions_comment_user_key unique (comment_id, user_id)
);

alter table public.post_comment_reactions enable row level security;

grant select, insert, update, delete on public.post_comment_reactions to authenticated;

drop policy if exists "read reactions on visible comments" on public.post_comment_reactions;
create policy "read reactions on visible comments"
on public.post_comment_reactions for select to authenticated
using (
  exists (
    select 1 from public.post_comments c
    where c.id = post_comment_reactions.comment_id
  )
);

drop policy if exists "users add own comment reactions" on public.post_comment_reactions;
create policy "users add own comment reactions"
on public.post_comment_reactions for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.post_comments c
    where c.id = post_comment_reactions.comment_id
  )
);

drop policy if exists "users update own comment reactions" on public.post_comment_reactions;
create policy "users update own comment reactions"
on public.post_comment_reactions for update to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "users delete own comment reactions" on public.post_comment_reactions;
create policy "users delete own comment reactions"
on public.post_comment_reactions for delete to authenticated
using (user_id = (select auth.uid()));

create index if not exists post_comments_post_parent_created_idx
  on public.post_comments(post_id, parent_id, created_at);

create index if not exists post_comment_reactions_comment_idx
  on public.post_comment_reactions(comment_id);
