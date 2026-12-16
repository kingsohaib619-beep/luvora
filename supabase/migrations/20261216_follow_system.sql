-- Luvora Follow System: relationships, private accounts, requests and in-app notifications.
alter table public.profiles add column if not exists is_private boolean not null default false;

create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'accepted' check (status in ('pending','accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint follows_not_self check (follower_id <> following_id),
  constraint follows_unique_pair unique (follower_id, following_id)
);
create index if not exists follows_following_status_idx on public.follows(following_id,status,created_at desc);
create index if not exists follows_follower_status_idx on public.follows(follower_id,status,created_at desc);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('new_follower','follow_request','follow_accepted')),
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_created_idx on public.notifications(user_id,created_at desc);
alter table public.follows enable row level security;
alter table public.notifications enable row level security;
revoke all on public.follows, public.notifications from anon, authenticated;
grant select on public.follows, public.notifications to authenticated;

drop policy if exists "users view own follow relations" on public.follows;
create policy "users view own follow relations" on public.follows for select to authenticated
using (follower_id = auth.uid() or following_id = auth.uid());
drop policy if exists "users view own notifications" on public.notifications;
create policy "users view own notifications" on public.notifications for select to authenticated
using (user_id = auth.uid());
drop policy if exists "users mark own notifications read" on public.notifications;
create policy "users mark own notifications read" on public.notifications for update to authenticated
using (user_id = auth.uid()) with check (user_id = auth.uid());

create or replace function public.follow_user(target_username text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid; v_private boolean; v_status text; v_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id,is_private into v_target,v_private from public.profiles where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 if v_target=auth.uid() then raise exception 'لا يمكنك متابعة حسابك الشخصي.'; end if;
 v_status := case when coalesce(v_private,false) then 'pending' else 'accepted' end;
 insert into public.follows(follower_id,following_id,status)
 values(auth.uid(),v_target,v_status)
 on conflict(follower_id,following_id) do update set status=case when follows.status='accepted' then 'accepted' else excluded.status end
 returning id,status into v_id,v_status;
 if v_status='pending' then
   insert into public.notifications(user_id,actor_id,kind) values(v_target,auth.uid(),'follow_request');
 else
   insert into public.notifications(user_id,actor_id,kind) values(v_target,auth.uid(),'new_follower');
 end if;
 return jsonb_build_object('status',v_status,'relationship_id',v_id);
end; $$;

create or replace function public.unfollow_user(target_username text)
returns void language plpgsql security definer set search_path=public as $$
declare v_target uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id into v_target from public.profiles where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 delete from public.follows where follower_id=auth.uid() and following_id=v_target;
end; $$;

create or replace function public.respond_follow_request(request_id uuid, accept_request boolean)
returns void language plpgsql security definer set search_path=public as $$
declare v_actor uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select follower_id into v_actor from public.follows where id=request_id and following_id=auth.uid() and status='pending' for update;
 if v_actor is null then raise exception 'طلب المتابعة غير موجود.'; end if;
 if accept_request then
   update public.follows set status='accepted',responded_at=now() where id=request_id;
   insert into public.notifications(user_id,actor_id,kind) values(v_actor,auth.uid(),'follow_accepted');
 else
   delete from public.follows where id=request_id;
 end if;
end; $$;

create or replace function public.get_follow_overview(target_username text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_target uuid; v_private boolean; v_following boolean:=false; v_follows_you boolean:=false; v_status text;
begin
 select id,is_private into v_target,v_private from public.profiles where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then return null; end if;
 if auth.uid() is not null then
   select status into v_status from public.follows where follower_id=auth.uid() and following_id=v_target;
   v_following := v_status='accepted';
   select exists(select 1 from public.follows where follower_id=v_target and following_id=auth.uid() and status='accepted') into v_follows_you;
 end if;
 return jsonb_build_object(
   'user_id',v_target,
   'followers_count',(select count(*) from public.follows where following_id=v_target and status='accepted'),
   'following_count',(select count(*) from public.follows where follower_id=v_target and status='accepted'),
   'is_private',coalesce(v_private,false),
   'is_following',v_following,
   'follows_you',v_follows_you,
   'request_status',case when v_status='pending' then 'pending' else null end,
   'can_view_lists',not coalesce(v_private,false) or v_following or auth.uid()=v_target
 );
end; $$;

create or replace function public.get_follow_list(target_username text, list_kind text)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare v_target uuid; v_private boolean; v_can_view boolean; v_result jsonb;
begin
 if list_kind not in ('followers','following') then raise exception 'نوع القائمة غير صالح.'; end if;
 select id,is_private into v_target,v_private from public.profiles where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then return '[]'::jsonb; end if;
 select (not coalesce(v_private,false)) or auth.uid()=v_target or exists(select 1 from public.follows where follower_id=auth.uid() and following_id=v_target and status='accepted') into v_can_view;
 if not coalesce(v_can_view,false) then raise exception 'هذه القائمة متاحة للمتابعين فقط.'; end if;
 if list_kind='followers' then
   select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,'verified',p.verified) order by f.created_at desc),'[]'::jsonb)
   into v_result from public.follows f join public.profiles p on p.id=f.follower_id where f.following_id=v_target and f.status='accepted';
 else
   select coalesce(jsonb_agg(jsonb_build_object('username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,'verified',p.verified) order by f.created_at desc),'[]'::jsonb)
   into v_result from public.follows f join public.profiles p on p.id=f.following_id where f.follower_id=v_target and f.status='accepted';
 end if;
 return v_result;
end; $$;

create or replace function public.get_follow_requests()
returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,'created_at',f.created_at) order by f.created_at desc),'[]'::jsonb)
 from public.follows f join public.profiles p on p.id=f.follower_id
 where f.following_id=auth.uid() and f.status='pending';
$$;

create or replace function public.get_my_notifications()
returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',n.id,'kind',n.kind,'read_at',n.read_at,'created_at',n.created_at,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url) order by n.created_at desc),'[]'::jsonb)
 from public.notifications n left join public.profiles p on p.id=n.actor_id
 where n.user_id=auth.uid() limit 100;
$$;

create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path=public as $$
 update public.notifications set read_at=now() where user_id=auth.uid() and read_at is null;
$$;

revoke all on function public.follow_user(text),public.unfollow_user(text),public.respond_follow_request(uuid,boolean),public.get_follow_overview(text),public.get_follow_list(text,text),public.get_follow_requests(),public.get_my_notifications(),public.mark_notifications_read() from public,anon;
grant execute on function public.follow_user(text),public.unfollow_user(text),public.respond_follow_request(uuid,boolean),public.get_follow_overview(text),public.get_follow_list(text,text),public.get_follow_requests(),public.get_my_notifications(),public.mark_notifications_read() to authenticated;


-- Respect private-account visibility at the database view layer, not only in the UI.
create or replace view public.public_profiles
with (security_barrier = true) as
select
 p.username,
 p.display_name,
 case when (not p.is_private or p.id=auth.uid() or exists (
   select 1 from public.follows f
   where f.follower_id=auth.uid() and f.following_id=p.id and f.status='accepted'
 )) then p.bio else null end as bio,
 p.avatar_url,
 p.gender,
 case when (not p.is_private or p.id=auth.uid() or exists (
   select 1 from public.follows f
   where f.follower_id=auth.uid() and f.following_id=p.id and f.status='accepted'
 )) then p.cover_url else null end as cover_url,
 p.verified,
 case when (not p.is_private or p.id=auth.uid() or exists (
   select 1 from public.follows f
   where f.follower_id=auth.uid() and f.following_id=p.id and f.status='accepted'
 )) then p.profile_music_url else null end as profile_music_url,
 case when (not p.is_private or p.id=auth.uid() or exists (
   select 1 from public.follows f
   where f.follower_id=auth.uid() and f.following_id=p.id and f.status='accepted'
 )) then p.profile_music_title else null end as profile_music_title,
 public.is_admin() as is_admin,
 p.is_private
from public.profiles p
where p.username is not null and p.username <> '';

grant select on public.public_profiles to authenticated;
