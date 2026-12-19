-- Luvora Stories: 24-hour media stories with private-account and block-aware access.
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  media_path text not null,
  media_type text not null check (media_type in ('image','video')),
  caption text not null default '' check (char_length(caption) <= 240),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours'),
  constraint stories_expiry_after_creation check (expires_at > created_at)
);
create index if not exists stories_active_created_idx on public.stories(expires_at desc, created_at desc);
create index if not exists stories_user_active_idx on public.stories(user_id, expires_at desc, created_at desc);

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references auth.users(id) on delete cascade,
  viewed_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index if not exists story_views_viewer_idx on public.story_views(viewer_id, viewed_at desc);

create table if not exists public.story_reactions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null default '❤️' check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now(),
  unique (story_id, user_id, emoji)
);
create index if not exists story_reactions_story_idx on public.story_reactions(story_id, created_at desc);

alter table public.stories enable row level security;
alter table public.story_views enable row level security;
alter table public.story_reactions enable row level security;

drop policy if exists "users read visible active stories" on public.stories;
create policy "users read visible active stories" on public.stories
for select to authenticated
using (
  expires_at > now()
  and (
    user_id = (select auth.uid())
    or (
      not exists (
        select 1 from public.profile_blocks b
        where (b.blocker_id = (select auth.uid()) and b.blocked_id = stories.user_id)
           or (b.blocker_id = stories.user_id and b.blocked_id = (select auth.uid()))
      )
      and (
        exists (select 1 from public.profiles p where p.id = stories.user_id and coalesce(p.is_private,false)=false)
        or exists (select 1 from public.follows f where f.follower_id=(select auth.uid()) and f.following_id=stories.user_id and f.status='accepted')
      )
    )
  )
);
drop policy if exists "users create own stories" on public.stories;
create policy "users create own stories" on public.stories
for insert to authenticated
with check (user_id = (select auth.uid()) and expires_at > now() and expires_at <= now() + interval '25 hours');
drop policy if exists "owners delete own stories" on public.stories;
create policy "owners delete own stories" on public.stories
for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "story owners read viewers" on public.story_views;
create policy "story owners read viewers" on public.story_views
for select to authenticated
using (viewer_id = (select auth.uid()) or exists (select 1 from public.stories s where s.id=story_id and s.user_id=(select auth.uid())));
drop policy if exists "users record views on visible stories" on public.story_views;
create policy "users record views on visible stories" on public.story_views
for insert to authenticated
with check (viewer_id = (select auth.uid()) and exists (select 1 from public.stories s where s.id=story_id and s.user_id <> (select auth.uid())));

drop policy if exists "story owners read reactions" on public.story_reactions;
create policy "story owners read reactions" on public.story_reactions
for select to authenticated
using (user_id = (select auth.uid()) or exists (select 1 from public.stories s where s.id=story_id and s.user_id=(select auth.uid())));
drop policy if exists "users react to visible stories" on public.story_reactions;
create policy "users react to visible stories" on public.story_reactions
for insert to authenticated
with check (user_id = (select auth.uid()) and exists (select 1 from public.stories s where s.id=story_id and s.user_id <> (select auth.uid())));
drop policy if exists "users remove own story reactions" on public.story_reactions;
create policy "users remove own story reactions" on public.story_reactions
for delete to authenticated using (user_id = (select auth.uid()));

grant select, insert, delete on public.stories to authenticated;
grant select, insert on public.story_views to authenticated;
grant select, insert, delete on public.story_reactions to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('luvora-stories','luvora-stories',false,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/quicktime','video/webm','video/x-m4v'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "story owners upload own media" on storage.objects;
create policy "story owners upload own media" on storage.objects
for insert to authenticated
with check (bucket_id='luvora-stories' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "read media for visible stories" on storage.objects;
create policy "read media for visible stories" on storage.objects
for select to authenticated
using (
  bucket_id='luvora-stories'
  and (
    (storage.foldername(name))[1]=(select auth.uid())::text
    or exists (select 1 from public.stories s where s.media_path=name)
  )
);
drop policy if exists "story owners delete own media" on storage.objects;
create policy "story owners delete own media" on storage.objects
for delete to authenticated
using (bucket_id='luvora-stories' and (storage.foldername(name))[1]=(select auth.uid())::text);
