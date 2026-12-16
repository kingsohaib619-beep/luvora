-- Luvora posts, reels and reposts
create table if not exists public.posts (
 id uuid primary key default gen_random_uuid(),
 author_id uuid not null references auth.users(id) on delete cascade,
 post_type text not null check (post_type in ('post','reel','repost')),
 content text not null default '',
 media_url text,
 media_type text,
 original_post_id uuid references public.posts(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint posts_media_type_check check (media_type is null or media_type in ('image','video')),
 constraint posts_repost_shape check (
   (post_type='repost' and original_post_id is not null and media_url is null) or
   (post_type<>'repost' and original_post_id is null)
 )
);
create index if not exists posts_author_created_idx on public.posts(author_id,created_at desc);
create index if not exists posts_original_idx on public.posts(original_post_id);
alter table public.posts enable row level security;
revoke all on public.posts from anon;
grant select,insert,delete on public.posts to authenticated;
drop policy if exists "read visible profile posts" on public.posts;
create policy "read visible profile posts" on public.posts for select to authenticated
using (
 author_id=auth.uid()
 or exists(select 1 from public.profiles p where p.id=posts.author_id and not p.is_private)
 or exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=posts.author_id and f.status='accepted')
);
create or replace function public.can_repost_post(target_post_id uuid, viewer_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
set row_security = off
as $$
 select exists (
  select 1
  from public.posts op
  left join public.profiles p on p.id = op.author_id
  where op.id = target_post_id
    and (
      op.author_id = viewer_id
      or coalesce(p.is_private, false) = false
      or exists (
        select 1 from public.follows f
        where f.follower_id = viewer_id
          and f.following_id = op.author_id
          and f.status = 'accepted'
      )
    )
 );
$$;
revoke all on function public.can_repost_post(uuid,uuid) from public, anon;
grant execute on function public.can_repost_post(uuid,uuid) to authenticated;

drop policy if exists "authors create own posts" on public.posts;
create policy "authors create own posts" on public.posts
for insert to authenticated
with check (
 author_id = auth.uid()
 and (
  (post_type in ('post','reel') and original_post_id is null)
  or
  (post_type = 'repost' and original_post_id is not null
    and public.can_repost_post(original_post_id, auth.uid()))
 )
);
drop policy if exists "authors delete own posts" on public.posts;
create policy "authors delete own posts" on public.posts for delete to authenticated
using(author_id=auth.uid());

create or replace function public.get_profile_posts(target_username text, tab_name text default 'posts')
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_target uuid; v_private boolean; v_can_view boolean; v_result jsonb;
begin
 if tab_name not in ('posts','reels','reposts') then raise exception 'Invalid posts tab'; end if;
 select id,is_private into v_target,v_private from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then return '[]'::jsonb; end if;
 v_can_view := auth.uid()=v_target or not coalesce(v_private,false)
   or exists(select 1 from public.follows where follower_id=auth.uid() and following_id=v_target and status='accepted');
 if not coalesce(v_can_view,false) then return '[]'::jsonb; end if;
 if tab_name='reposts' then
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',p.id,'post_type',p.post_type,'content',p.content,'created_at',p.created_at,
   'author_username',a.username,'author_name',a.display_name,'author_avatar',a.avatar_url,
   'original_id',o.id,'original_type',o.post_type,'original_content',o.content,
   'media_url',o.media_url,'media_type',o.media_type,
   'original_username',oa.username,'original_name',oa.display_name,'original_avatar',oa.avatar_url
  ) order by p.created_at desc),'[]'::jsonb)
  into v_result from public.posts p join public.posts o on o.id=p.original_post_id
  join public.profiles a on a.id=p.author_id join public.profiles oa on oa.id=o.author_id
  where p.author_id=v_target and p.post_type='repost'
    and (o.author_id=auth.uid() or not exists(select 1 from public.profiles op where op.id=o.author_id and op.is_private)
      or exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=o.author_id and f.status='accepted'));
 else
  select coalesce(jsonb_agg(jsonb_build_object(
   'id',p.id,'post_type',p.post_type,'content',p.content,'media_url',p.media_url,
   'media_type',p.media_type,'created_at',p.created_at,
   'author_username',a.username,'author_name',a.display_name,'author_avatar',a.avatar_url
  ) order by p.created_at desc),'[]'::jsonb)
  into v_result from public.posts p join public.profiles a on a.id=p.author_id
  where p.author_id=v_target and p.post_type=case when tab_name='reels' then 'reel' else 'post' end;
 end if;
 return v_result;
end; $$;
revoke all on function public.get_profile_posts(text,text) from public,anon;
grant execute on function public.get_profile_posts(text,text) to authenticated;
