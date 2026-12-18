-- Luvora security and integrity fixes (2026-12-19)
-- Idempotent migration. Apply after the existing schema and timestamped migrations.

-- Restrict direct profile-row access to the account owner and administrators.
alter table public.profiles enable row level security;
drop policy if exists "authenticated users can view profiles" on public.profiles;
drop policy if exists "profiles read own" on public.profiles;
drop policy if exists "profiles update own" on public.profiles;
drop policy if exists "users update own profile" on public.profiles;
drop policy if exists "profiles read self or admins" on public.profiles;
drop policy if exists "profiles update own row" on public.profiles;
create policy "profiles read self or admins"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_admin());
create policy "profiles update own row"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Column-level UPDATE: no client writes to email, role, verified, banned_until or id.
revoke update on table public.profiles from authenticated, anon, public;
revoke update (id, email, role, verified, banned_until)
  on table public.profiles from authenticated, anon, public;
grant update (
  display_name, bio, avatar_url, gender, cover_url, username,
  is_private, profile_music_url, profile_music_title, updated_at
) on table public.profiles to authenticated;
grant select on table public.profiles to authenticated;

-- Defense in depth: sensitive account flags cannot be changed by a non-admin client,
-- even if a broad UPDATE grant is accidentally reintroduced later.
create or replace function public.prevent_client_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.email is distinct from old.email
      or new.role is distinct from old.role
      or new.verified is distinct from old.verified
      or new.banned_until is distinct from old.banned_until then
      raise exception 'تغيير بيانات الصلاحيات والحساب محصور بالإدارة.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role on public.profiles;
drop trigger if exists protect_profile_privileged_fields on public.profiles;
create trigger protect_profile_privileged_fields
before update of email, role, verified, banned_until on public.profiles
for each row execute function public.prevent_client_profile_privilege_escalation();
revoke all on function public.prevent_client_profile_privilege_escalation() from public,anon,authenticated;

-- Presence preference is created before the safe profile projection uses it.
alter table public.profiles add column if not exists hide_presence boolean not null default false;
revoke update (id, email, role, created_at, display_name, bio, avatar_url, updated_at, gender, cover_url, username, verified, profile_music_url, profile_music_title, banned_until, is_private, hide_presence) on table public.profiles from authenticated, anon, public;
grant update (display_name, bio, avatar_url, gender, cover_url, username, is_private, profile_music_url, profile_music_title, updated_at, hide_presence) on table public.profiles to authenticated;

-- Canonical safe public profile projection.
create or replace view public.public_profiles
with (security_barrier = true) as
select
  p.username,
  p.display_name,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.bio else null::text end as bio,
  p.avatar_url,
  p.gender,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.cover_url else null::text end as cover_url,
  p.verified,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.profile_music_url else null::text end as profile_music_url,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.profile_music_title else null::text end as profile_music_title,
  (p.role = 'admin') as is_admin,
  p.is_private,
  p.id,
  case when p.id=auth.uid() then p.hide_presence else false end as hide_presence
from public.profiles p
where p.username is not null and p.username <> '';
revoke all on public.public_profiles from public, anon;
grant select on public.public_profiles to authenticated, anon;

-- Public gift endpoint returns only fields needed by the recipient page.
create or replace function public.get_public_gift(p_slug text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'recipient',g.recipient,'sender',g.sender,'title',g.title,'message',g.message,
    'accent',g.accent,'effects',g.effects,'media',g.media,'music_url',g.music_url,
    'template_key',g.template_key,'template_id',g.template_id
  )
  from public.gifts g where g.slug = p_slug limit 1;
$$;
revoke all on function public.get_public_gift(text) from public;
grant execute on function public.get_public_gift(text) to anon, authenticated;

-- Public visitors read a safe projection; authenticated owners retain full access
-- to their own row through the owners-manage policy on link_pages.
drop policy if exists "public reads published link pages" on public.link_pages;
revoke select on table public.link_pages from anon, public;
grant select, insert, update, delete on table public.link_pages to authenticated;

create or replace view public.public_link_pages
with (security_barrier = true) as
select slug, display_name, bio, avatar_url, theme, button_style, links, is_published
from public.link_pages
where is_published = true;
revoke all on public.public_link_pages from public;
grant select on public.public_link_pages to anon, authenticated;


-- Username availability check used by signup; returns no profile data.
create or replace function public.is_username_available(p_username text)
returns boolean language sql stable security definer set search_path = public
as $$
  select case when p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then false
    else not exists (select 1 from public.profiles p where lower(p.username)=lower(p_username)) end;
$$;
revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- Explicit media allow-list includes iPhone QuickTime video and WebM audio.
update storage.buckets set allowed_mime_types = array[
 'image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime',
 'audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/webm'
] where id='gift-media';


-- One result per conversation, including the latest message and unread count.
create or replace function public.get_my_conversations()
returns jsonb language sql stable security definer set search_path = public
as $$
  with mine as (
    select m.*, case when m.sender_id=auth.uid() then m.recipient_id else m.sender_id end as other_user_id
    from public.direct_messages m
    where auth.uid() is not null and (m.sender_id=auth.uid() or m.recipient_id=auth.uid())
  ),
  latest as (select distinct on (other_user_id) * from mine order by other_user_id,created_at desc,id desc),
  unread as (select other_user_id,count(*)::integer as unread_count from mine
    where recipient_id=auth.uid() and read_at is null and deleted_at is null group by other_user_id)
  select coalesce(jsonb_agg(jsonb_build_object(
    'user_id',l.other_user_id,'unread_count',coalesce(u.unread_count,0),
    'message',jsonb_build_object('id',l.id,'sender_id',l.sender_id,'recipient_id',l.recipient_id,
      'body',l.body,'media_type',l.media_type,'media_path',l.media_path,'media_name',l.media_name,
      'created_at',l.created_at,'read_at',l.read_at,'deleted_at',l.deleted_at,'reply_to_id',l.reply_to_id)
  ) order by l.created_at desc),'[]'::jsonb)
  from latest l left join unread u on u.other_user_id=l.other_user_id;
$$;
revoke all on function public.get_my_conversations() from public, anon;
grant execute on function public.get_my_conversations() to authenticated;

-- Aggregate engagement counts in PostgreSQL rather than fetching every row into the browser.
create or replace function public.get_post_engagement_counts(p_post_ids uuid[])
returns table(post_id uuid,likes_count bigint,dislikes_count bigint,comments_count bigint,shares_count bigint)
language plpgsql stable security definer set search_path=public
as $$
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
  if coalesce(cardinality(p_post_ids),0)>50 then raise exception 'عدد المنشورات المطلوب كبير جداً.'; end if;
  return query
  select p.id,(select count(*) from public.post_likes l where l.post_id=p.id),
    (select count(*) from public.post_reactions r where r.post_id=p.id and r.emoji='👎'),
    (select count(*) from public.post_comments c where c.post_id=p.id),
    (select count(*) from public.post_shares s where s.post_id=p.id)
  from public.posts p left join public.profiles owner on owner.id=p.author_id
  where p.id=any(coalesce(p_post_ids,'{}'::uuid[]))
    and (p.author_id=auth.uid() or not coalesce(owner.is_private,false)
      or exists(select 1 from public.follows f where f.follower_id=auth.uid() and f.following_id=p.author_id and f.status='accepted'));
end;
$$;
revoke all on function public.get_post_engagement_counts(uuid[]) from public, anon;
grant execute on function public.get_post_engagement_counts(uuid[]) to authenticated;


-- Allow administrators to update moderation status while regular users cannot.
grant update(status) on public.post_reports, public.profile_reports to authenticated;
drop policy if exists "admins update post report status" on public.post_reports;
create policy "admins update post report status" on public.post_reports
for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "admins update profile report status" on public.profile_reports;
create policy "admins update profile report status" on public.profile_reports
for update to authenticated using (public.is_admin()) with check (public.is_admin());


-- Block-aware messaging and follow requests.
drop policy if exists "sender inserts direct messages" on public.direct_messages;
create policy "sender inserts direct messages"
on public.direct_messages for insert to authenticated
with check (
  auth.uid() = sender_id and sender_id <> recipient_id
  -- recipient_id has a foreign key to auth.users; do not query profiles here,
  -- because profile RLS intentionally hides other users' rows.
  and not exists (
    select 1 from public.profile_blocks b
    where (b.blocker_id=sender_id and b.blocked_id=recipient_id)
       or (b.blocker_id=recipient_id and b.blocked_id=sender_id)
  )
);

create or replace function public.follow_user(target_username text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid; v_private boolean; v_status text; v_old_status text; v_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id,is_private into v_target,v_private from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 if v_target=auth.uid() then raise exception 'لا يمكنك متابعة حسابك الشخصي.'; end if;
 if exists(select 1 from public.profile_blocks b where
   (b.blocker_id=auth.uid() and b.blocked_id=v_target) or
   (b.blocker_id=v_target and b.blocked_id=auth.uid())) then
   raise exception 'لا يمكن متابعة هذا الحساب بسبب إعدادات الحظر.' using errcode='42501';
 end if;
 select status into v_old_status from public.follows
 where follower_id=auth.uid() and following_id=v_target for update;
 v_status:=case when coalesce(v_private,false) then 'pending' else 'accepted' end;
 insert into public.follows(follower_id,following_id,status)
 values(auth.uid(),v_target,v_status)
 on conflict(follower_id,following_id) do update
 set status=case when follows.status='accepted' then 'accepted' else excluded.status end
 returning id,status into v_id,v_status;
 if v_old_status is distinct from v_status then
   insert into public.notifications(user_id,actor_id,kind,target_id,target_type,metadata)
   values(v_target,auth.uid(),case when v_status='pending' then 'follow_request' else 'new_follower' end,
     v_id,'follow',jsonb_build_object('follow_id',v_id));
 end if;
 return jsonb_build_object('status',v_status,'relationship_id',v_id);
end;
$$;
revoke all on function public.follow_user(text) from public,anon;
grant execute on function public.follow_user(text) to authenticated;

create or replace function public.respond_follow_request(request_id uuid, accept_request boolean)
returns void language plpgsql security definer set search_path=public as $$
declare v_actor uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select follower_id into v_actor from public.follows
 where id=request_id and following_id=auth.uid() and status='pending' for update;
 if v_actor is null then raise exception 'طلب المتابعة غير موجود.' using errcode='P0002'; end if;
 if accept_request then
   update public.follows set status='accepted' where id=request_id;
   insert into public.notifications(user_id,actor_id,kind,target_id,target_type,metadata)
   values(v_actor,auth.uid(),'follow_accepted',request_id,'follow',jsonb_build_object('follow_id',request_id));
 else
   delete from public.follows where id=request_id;
 end if;
end;
$$;
-- Link existing pending follow-request notifications to the actual request row.
update public.notifications n
set target_id=f.id,target_type='follow',
    metadata=coalesce(n.metadata,'{}'::jsonb)||jsonb_build_object('follow_id',f.id)
from public.follows f
where n.kind='follow_request' and n.user_id=f.following_id and n.actor_id=f.follower_id
  and f.status='pending' and n.target_id is null;

revoke all on function public.respond_follow_request(uuid,boolean) from public,anon;
grant execute on function public.respond_follow_request(uuid,boolean) to authenticated;

-- Validate message attachment ownership in the database, not only in the browser.
create or replace function public.validate_direct_message_media_path()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.media_path is not null and split_part(new.media_path,'/',1) <> new.sender_id::text then
   raise exception 'مسار المرفق يجب أن يكون ضمن مجلد المرسل.' using errcode='42501';
 end if;
 if new.body is not null and char_length(new.body)>5000 then
   raise exception 'الرسالة أطول من الحد المسموح (5000 حرف).';
 end if;
 return new;
end;
$$;
drop trigger if exists validate_direct_message_media_path on public.direct_messages;
create trigger validate_direct_message_media_path
before insert or update of media_path,body on public.direct_messages
for each row execute function public.validate_direct_message_media_path();
revoke all on function public.validate_direct_message_media_path() from public,anon,authenticated;

-- Database-side content limits; NOT VALID avoids failing on legacy rows but
-- enforces the checks for new and subsequently updated records.
do $$
begin
 if not exists(select 1 from pg_constraint where conname='posts_content_length_limit') then
  alter table public.posts add constraint posts_content_length_limit
   check (content is null or char_length(content)<=2200) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='profiles_bio_length_limit') then
  alter table public.profiles add constraint profiles_bio_length_limit
   check (bio is null or char_length(bio)<=180) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='profiles_display_name_length_limit') then
  alter table public.profiles add constraint profiles_display_name_length_limit
   check (display_name is null or char_length(display_name)<=60) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='direct_messages_body_length_limit') then
  alter table public.direct_messages add constraint direct_messages_body_length_limit
   check (body is null or char_length(body)<=5000) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='post_reports_details_length_limit') then
  alter table public.post_reports add constraint post_reports_details_length_limit
   check (details is null or char_length(details)<=1000) not valid;
 end if;
 if not exists(select 1 from pg_constraint where conname='link_pages_links_count_limit') then
  alter table public.link_pages add constraint link_pages_links_count_limit
   check (jsonb_typeof(links)='array' and jsonb_array_length(links)<=30) not valid;
 end if;
end;
$$;

-- The older notification RPC had LIMIT applied to the aggregate row. Limit source rows instead.
create or replace function public.get_my_notifications()
returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'kind',n.kind,'read_at',n.read_at,'created_at',n.created_at,
  'actor_id',n.actor_id,'target_id',n.target_id,'target_type',n.target_type,
  'preview',n.preview,'metadata',n.metadata,
  'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url
 ) order by n.created_at desc),'[]'::jsonb)
 from (select * from public.notifications where user_id=auth.uid()
       order by created_at desc limit 100) n
 left join public.profiles p on p.id=n.actor_id
 where auth.uid() is not null;
$$;
revoke all on function public.get_my_notifications() from public,anon;
grant execute on function public.get_my_notifications() to authenticated;

-- Ensure relevant tables are present in Realtime on projects where the publication exists.
do $$
declare t text;
begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
  foreach t in array array['posts','post_likes','post_reactions','post_comments','post_shares'] loop
   if to_regclass('public.'||t) is not null
      and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
    execute format('alter publication supabase_realtime add table public.%I',t);
   end if;
  end loop;
 end if;
end;
$$;

-- Align the private chat bucket with the actual accepted MIME types and UI limit.
update storage.buckets set
 file_size_limit=52428800,
 allowed_mime_types=array[
  'image/jpeg','image/png','image/webp','image/gif',
  'video/mp4','video/quicktime','video/x-m4v','video/webm','video/x-matroska',
  'video/x-msvideo','video/3gpp','video/3gpp2','video/mpeg','video/ogg',
  'video/mp2t','video/x-ms-wmv','video/x-flv','video/x-ms-asf','video/x-dv',
  'audio/webm','audio/ogg','audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav',
  'application/pdf','text/plain'
]
where id='luvora-chat-media';



-- Availability check includes unpublished slugs without exposing their rows.
create or replace function public.is_link_slug_available(p_slug text,p_owner_id uuid default auth.uid())
returns boolean language sql stable security definer set search_path=public as $$
 select case when p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{2,29}$' then false
 else not exists(select 1 from public.link_pages lp where lp.slug=p_slug and lp.owner_id is distinct from p_owner_id) end;
$$;
revoke all on function public.is_link_slug_available(text,uuid) from public;
grant execute on function public.is_link_slug_available(text,uuid) to authenticated;

-- Basic database-enforced action throttling.
create table if not exists public.luvora_action_rate_limits(
 id bigint generated always as identity primary key,
 user_id uuid not null references auth.users(id) on delete cascade,
 action_name text not null,
 created_at timestamptz not null default now()
);
create index if not exists luvora_action_rate_limits_lookup_idx
 on public.luvora_action_rate_limits(user_id,action_name,created_at desc);
alter table public.luvora_action_rate_limits enable row level security;
revoke all on public.luvora_action_rate_limits from public,anon,authenticated;

create or replace function public.enforce_luvora_action_rate_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare v_user uuid; v_action text; v_limit integer; v_window interval; v_count integer;
begin
 if tg_table_name='posts' then v_user:=new.author_id;
 elsif tg_table_name='direct_messages' then v_user:=new.sender_id;
 elsif tg_table_name in ('post_comments','post_likes','post_reactions','post_shares') then v_user:=new.user_id;
 elsif tg_table_name in ('post_reports','profile_reports') then v_user:=new.reporter_id;
 elsif tg_table_name='follows' then v_user:=new.follower_id;
 else v_user:=auth.uid();
 end if;
 if v_user is null then raise exception 'تعذر تحديد صاحب العملية.'; end if;
 if random()<0.02 then delete from public.luvora_action_rate_limits where created_at < now()-interval '2 days'; end if;
 v_action:=tg_table_name;
 if tg_table_name in ('post_likes','post_reactions','post_shares') then
   v_limit:=30;v_window:=interval '1 minute';
 elsif tg_table_name='direct_messages' then
   v_limit:=20;v_window:=interval '1 minute';
 elsif tg_table_name='posts' then
   v_limit:=5;v_window:=interval '5 minutes';
 elsif tg_table_name='post_comments' then
   v_limit:=10;v_window:=interval '1 minute';
 elsif tg_table_name in ('post_reports','profile_reports') then
   v_limit:=5;v_window:=interval '1 hour';
 elsif tg_table_name='follows' then
   v_limit:=30;v_window:=interval '1 hour';
 else return new;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(v_user::text||':'||v_action,0));
 select count(*) into v_count from public.luvora_action_rate_limits
 where user_id=v_user and action_name=v_action and created_at>now()-v_window;
 if v_count>=v_limit then raise exception 'تجاوزت الحد المسموح من العمليات. حاول لاحقاً.' using errcode='P0001'; end if;
 insert into public.luvora_action_rate_limits(user_id,action_name) values(v_user,v_action);
 return new;
end;
$$;
revoke all on function public.enforce_luvora_action_rate_limit() from public,anon,authenticated;
drop trigger if exists luvora_rate_posts on public.posts;
create trigger luvora_rate_posts before insert on public.posts for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_messages on public.direct_messages;
create trigger luvora_rate_messages before insert on public.direct_messages for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_comments on public.post_comments;
create trigger luvora_rate_comments before insert on public.post_comments for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_likes on public.post_likes;
create trigger luvora_rate_likes before insert on public.post_likes for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_reactions on public.post_reactions;
create trigger luvora_rate_reactions before insert on public.post_reactions for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_shares on public.post_shares;
create trigger luvora_rate_shares before insert on public.post_shares for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_post_reports on public.post_reports;
create trigger luvora_rate_post_reports before insert on public.post_reports for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_profile_reports on public.profile_reports;
create trigger luvora_rate_profile_reports before insert on public.profile_reports for each row execute function public.enforce_luvora_action_rate_limit();
drop trigger if exists luvora_rate_follows on public.follows;
create trigger luvora_rate_follows before insert on public.follows for each row execute function public.enforce_luvora_action_rate_limit();



-- Let each member hide their online/last-seen presence.

create or replace function public.can_view_user_presence(p_user_id uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select p_user_id=auth.uid() or not coalesce(
   (select p.hide_presence from public.profiles p where p.id=p_user_id),false
 );
$$;
revoke all on function public.can_view_user_presence(uuid) from public,anon;
grant execute on function public.can_view_user_presence(uuid) to authenticated;
drop policy if exists "authenticated read user presence" on public.luvora_user_presence;
drop policy if exists "read visible user presence" on public.luvora_user_presence;
create policy "read visible user presence" on public.luvora_user_presence
for select to authenticated using (public.can_view_user_presence(user_id));


-- Prevent duplicate repost/share records for the same account and target.
create unique index if not exists posts_one_repost_per_user_idx
 on public.posts(author_id,original_post_id)
 where post_type='repost' and original_post_id is not null;
create unique index if not exists post_shares_one_per_user_idx
 on public.post_shares(post_id,user_id)
 where user_id is not null;


-- Trigger functions are invoked by PostgreSQL triggers, never through the Data API.
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.luvora_apply_notification_preferences() from public, anon, authenticated;
revoke all on function public.luvora_notify_activity() from public, anon, authenticated;
revoke all on function public.luvora_validate_comment_parent() from public, anon, authenticated;
revoke all on function public.prevent_client_role_escalation() from public, anon, authenticated;

-- The admin predicate is needed by authenticated RLS policies, not anonymous clients.
revoke all on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Split public template reads from signed-in admin visibility.
drop policy if exists "active templates public" on public.templates;
drop policy if exists "active templates authenticated" on public.templates;
drop policy if exists "admin manages templates" on public.templates;
create policy "active templates public"
on public.templates for select to anon using (is_active = true);
create policy "active templates authenticated"
on public.templates for select to authenticated using (is_active = true or public.is_admin());
create policy "admin inserts templates"
on public.templates for insert to authenticated with check (public.is_admin());
create policy "admin updates templates"
on public.templates for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "admin deletes templates"
on public.templates for delete to authenticated using (public.is_admin());
drop policy if exists "admin reads template uploads" on public.template_uploads;

-- Missing foreign-key indexes reported by the Supabase performance advisor.
create index if not exists gifts_owner_id_idx on public.gifts(owner_id);
create index if not exists gifts_template_id_idx on public.gifts(template_id);
create index if not exists luvora_message_reactions_user_id_idx on public.luvora_message_reactions(user_id);
create index if not exists notifications_actor_id_idx on public.notifications(actor_id);
create index if not exists post_comment_reactions_user_id_idx on public.post_comment_reactions(user_id);
create index if not exists post_comments_parent_id_idx on public.post_comments(parent_id);
create index if not exists post_comments_user_id_idx on public.post_comments(user_id);
create index if not exists post_likes_user_id_idx on public.post_likes(user_id);
create index if not exists post_reactions_user_id_idx on public.post_reactions(user_id);
create index if not exists post_reports_post_id_idx on public.post_reports(post_id);
create index if not exists post_shares_user_id_idx on public.post_shares(user_id);
create index if not exists profile_reports_reported_id_idx on public.profile_reports(reported_id);
create index if not exists profile_reports_reporter_id_idx on public.profile_reports(reporter_id);
create index if not exists template_uploads_uploaded_by_idx on public.template_uploads(uploaded_by);
create index if not exists templates_created_by_idx on public.templates(created_by);


-- Safe username availability RPC used by the signup form.
create or replace function public.is_username_available(p_username text)
returns boolean language sql stable security definer set search_path=public as $$
 select case
  when p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then false
  else not exists(
   select 1 from public.profiles p
   where lower(p.username)=lower(p_username)
     and (auth.uid() is null or p.id<>auth.uid())
  )
 end;
$$;
revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon,authenticated;

