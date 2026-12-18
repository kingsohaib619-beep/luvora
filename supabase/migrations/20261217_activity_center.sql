-- Luvora unified activity center: likes, reactions, comments, follows and messages.
alter table public.notifications
  add column if not exists target_id uuid,
  add column if not exists target_type text,
  add column if not exists preview text,
  add column if not exists metadata jsonb not null default '{}'::jsonb,
  add column if not exists dedupe_key text;

alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check
  check (kind in ('new_follower','follow_request','follow_accepted','post_like','post_reaction','post_comment','comment_reply','new_message','message_reaction'));

create index if not exists notifications_user_unread_idx on public.notifications(user_id,created_at desc) where read_at is null;
create unique index if not exists notifications_dedupe_idx on public.notifications(user_id,dedupe_key) where dedupe_key is not null;


-- Per-account in-app notification preferences.
create table if not exists public.notification_preferences (
 user_id uuid primary key references auth.users(id) on delete cascade,
 likes_enabled boolean not null default true,
 reactions_enabled boolean not null default true,
 comments_enabled boolean not null default true,
 follows_enabled boolean not null default true,
 messages_enabled boolean not null default true,
 updated_at timestamptz not null default now()
);
alter table public.notification_preferences enable row level security;
drop policy if exists "users read own notification preferences" on public.notification_preferences;
create policy "users read own notification preferences" on public.notification_preferences for select to authenticated using(user_id=auth.uid());
drop policy if exists "users create own notification preferences" on public.notification_preferences;
create policy "users create own notification preferences" on public.notification_preferences for insert to authenticated with check(user_id=auth.uid());
drop policy if exists "users update own notification preferences" on public.notification_preferences;
create policy "users update own notification preferences" on public.notification_preferences for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select,insert,update on public.notification_preferences to authenticated;

create or replace function public.luvora_apply_notification_preferences()
returns trigger language plpgsql security definer set search_path=public as $$
declare p public.notification_preferences%rowtype; enabled boolean:=true;
begin
 select * into p from public.notification_preferences where user_id=new.user_id;
 if not found then return new; end if;
 if new.kind in ('post_like') then enabled:=p.likes_enabled;
 elsif new.kind in ('post_reaction','message_reaction') then enabled:=p.reactions_enabled;
 elsif new.kind in ('post_comment','comment_reply') then enabled:=p.comments_enabled;
 elsif new.kind in ('new_follower','follow_request','follow_accepted') then enabled:=p.follows_enabled;
 elsif new.kind='new_message' then enabled:=p.messages_enabled;
 end if;
 if not enabled then return null; end if;
 return new;
end; $$;
drop trigger if exists luvora_notification_preferences_trigger on public.notifications;
create trigger luvora_notification_preferences_trigger before insert on public.notifications
for each row execute function public.luvora_apply_notification_preferences();

-- Post engagement primitives. They are private to signed-in users and respect post visibility.
create table if not exists public.post_likes (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 unique(post_id,user_id)
);
create table if not exists public.post_reactions (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 emoji text not null check(char_length(emoji) between 1 and 16),
 created_at timestamptz not null default now(),
 unique(post_id,user_id,emoji)
);
create table if not exists public.post_comments (
 id uuid primary key default gen_random_uuid(),
 post_id uuid not null references public.posts(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 parent_id uuid references public.post_comments(id) on delete cascade,
 body text not null check(length(btrim(body)) between 1 and 2200),
 created_at timestamptz not null default now()
);
create index if not exists post_likes_post_idx on public.post_likes(post_id,created_at desc);
create index if not exists post_reactions_post_idx on public.post_reactions(post_id,created_at desc);
create index if not exists post_comments_post_idx on public.post_comments(post_id,created_at asc);
alter table public.post_likes enable row level security;
alter table public.post_reactions enable row level security;
alter table public.post_comments enable row level security;

drop policy if exists "read likes on visible posts" on public.post_likes;
create policy "read likes on visible posts" on public.post_likes for select to authenticated
using(exists(select 1 from public.posts p where p.id=post_id));
drop policy if exists "users like visible posts" on public.post_likes;
create policy "users like visible posts" on public.post_likes for insert to authenticated
with check(user_id=auth.uid() and exists(select 1 from public.posts p where p.id=post_id and p.author_id<>auth.uid()));
drop policy if exists "users remove own likes" on public.post_likes;
create policy "users remove own likes" on public.post_likes for delete to authenticated using(user_id=auth.uid());

drop policy if exists "read reactions on visible posts" on public.post_reactions;
create policy "read reactions on visible posts" on public.post_reactions for select to authenticated
using(exists(select 1 from public.posts p where p.id=post_id));
drop policy if exists "users react to visible posts" on public.post_reactions;
create policy "users react to visible posts" on public.post_reactions for insert to authenticated
with check(user_id=auth.uid() and exists(select 1 from public.posts p where p.id=post_id and p.author_id<>auth.uid()));
drop policy if exists "users remove own post reactions" on public.post_reactions;
create policy "users remove own post reactions" on public.post_reactions for delete to authenticated using(user_id=auth.uid());

drop policy if exists "read comments on visible posts" on public.post_comments;
create policy "read comments on visible posts" on public.post_comments for select to authenticated
using(exists(select 1 from public.posts p where p.id=post_id));
drop policy if exists "users comment on visible posts" on public.post_comments;
create policy "users comment on visible posts" on public.post_comments for insert to authenticated
with check(user_id=auth.uid() and exists(select 1 from public.posts p where p.id=post_id));
drop policy if exists "users delete own comments" on public.post_comments;
create policy "users delete own comments" on public.post_comments for delete to authenticated using(user_id=auth.uid());
grant select,insert,delete on public.post_likes,public.post_reactions,public.post_comments to authenticated;


create or replace function public.luvora_validate_comment_parent()
returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.parent_id is not null and not exists(select 1 from public.post_comments where id=new.parent_id and post_id=new.post_id) then
   raise exception 'لا يمكن الرد على تعليق تابع لمنشور آخر.';
 end if;
 return new;
end; $$;
drop trigger if exists luvora_validate_comment_parent_trigger on public.post_comments;
create trigger luvora_validate_comment_parent_trigger before insert or update of parent_id,post_id on public.post_comments
for each row execute function public.luvora_validate_comment_parent();

-- One secure trigger function routes activity events to the target user's notification inbox.
create or replace function public.luvora_notify_activity()
returns trigger language plpgsql security definer set search_path=public as $$
declare
 v_recipient uuid; v_actor uuid; v_kind text; v_target uuid; v_type text; v_preview text; v_key text; v_meta jsonb:='{}'::jsonb; v_post_owner uuid;
begin
 if tg_table_name='direct_messages' then
   if new.deleted_at is not null then return new; end if;
   v_recipient:=new.recipient_id; v_actor:=new.sender_id; v_kind:='new_message'; v_target:=new.id; v_type:='message';
   v_preview:=case when new.body is not null then left(new.body,180) when new.media_type like 'audio/%' then 'أرسل رسالة صوتية' when new.media_type like 'image/%' then 'أرسل صورة' when new.media_type like 'video/%' then 'أرسل فيديو' else 'أرسل مرفقاً' end;
   v_key:='message:'||new.id::text;
   v_meta:=jsonb_build_object('conversation_user_id',new.sender_id);
 elsif tg_table_name='luvora_message_reactions' then
   select case when m.sender_id=new.user_id then m.recipient_id else m.sender_id end
   into v_recipient from public.direct_messages m where m.id=new.message_id;
   select sender_id into v_actor from public.direct_messages where id=new.message_id;
   if v_recipient is null or v_recipient=new.user_id then return new; end if;
   v_actor:=new.user_id; v_kind:='message_reaction'; v_target:=new.message_id; v_type:='message';
   v_preview:='تفاعل مع رسالتك بـ '||new.emoji; v_key:='message-reaction:'||new.id::text;
   v_meta:=jsonb_build_object('emoji',new.emoji,'conversation_user_id',new.user_id);
 elsif tg_table_name='post_likes' then
   select author_id into v_recipient from public.posts where id=new.post_id;
   v_actor:=new.user_id; if v_recipient is null or v_recipient=v_actor then return new; end if;
   v_kind:='post_like'; v_target:=new.post_id; v_type:='post'; v_preview:='أعجب بمنشورك'; v_key:='post-like:'||new.id::text;
 elsif tg_table_name='post_reactions' then
   select author_id into v_recipient from public.posts where id=new.post_id;
   v_actor:=new.user_id; if v_recipient is null or v_recipient=v_actor then return new; end if;
   v_kind:='post_reaction'; v_target:=new.post_id; v_type:='post'; v_preview:='تفاعل مع منشورك بـ '||new.emoji; v_key:='post-reaction:'||new.id::text;
   v_meta:=jsonb_build_object('emoji',new.emoji);
 elsif tg_table_name='post_comments' then
   select author_id into v_post_owner from public.posts where id=new.post_id;
   v_actor:=new.user_id; v_target:=new.post_id; v_type:='post'; v_kind:=case when new.parent_id is null then 'post_comment' else 'comment_reply' end;
   v_preview:=left(new.body,180); v_key:='post-comment:'||new.id::text; v_meta:=jsonb_build_object('comment_id',new.id,'parent_id',new.parent_id);
   if new.parent_id is not null then
     select user_id into v_recipient from public.post_comments where id=new.parent_id;
     if v_recipient is not null and v_recipient<>v_actor then
       insert into public.notifications(user_id,actor_id,kind,target_id,target_type,preview,metadata,dedupe_key)
       values(v_recipient,v_actor,'comment_reply',v_target,v_type,v_preview,v_meta,v_key) on conflict do nothing;
     end if;
   end if;
   v_recipient:=v_post_owner;
 else
   return new;
 end if;
 if v_recipient is not null and v_actor is not null and v_recipient<>v_actor then
   insert into public.notifications(user_id,actor_id,kind,target_id,target_type,preview,metadata,dedupe_key)
   values(v_recipient,v_actor,v_kind,v_target,v_type,v_preview,v_meta,v_key) on conflict do nothing;
 end if;
 return new;
end; $$;

drop trigger if exists luvora_notify_new_message on public.direct_messages;
create trigger luvora_notify_new_message after insert on public.direct_messages
for each row execute function public.luvora_notify_activity();
drop trigger if exists luvora_notify_message_reaction on public.luvora_message_reactions;
create trigger luvora_notify_message_reaction after insert on public.luvora_message_reactions
for each row execute function public.luvora_notify_activity();
drop trigger if exists luvora_notify_post_like on public.post_likes;
create trigger luvora_notify_post_like after insert on public.post_likes
for each row execute function public.luvora_notify_activity();
drop trigger if exists luvora_notify_post_reaction on public.post_reactions;
create trigger luvora_notify_post_reaction after insert on public.post_reactions
for each row execute function public.luvora_notify_activity();
drop trigger if exists luvora_notify_post_comment on public.post_comments;
create trigger luvora_notify_post_comment after insert on public.post_comments
for each row execute function public.luvora_notify_activity();

-- Feed data is returned only for the signed-in account.
create or replace function public.get_notification_feed()
returns jsonb language sql stable security definer set search_path=public as $$
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',n.id,'kind',n.kind,'target_id',n.target_id,'target_type',n.target_type,'preview',n.preview,
  'metadata',n.metadata,'read_at',n.read_at,'created_at',n.created_at,
  'actor_id',n.actor_id,'username',p.username,'display_name',p.display_name,'avatar_url',p.avatar_url,'verified',p.verified
 ) order by n.created_at desc),'[]'::jsonb)
 from (select * from public.notifications where user_id=auth.uid() order by created_at desc limit 150) n
 left join public.profiles p on p.id=n.actor_id
 where auth.uid() is not null;
$$;
create or replace function public.mark_notification_read(p_notification_id uuid)
returns void language sql security definer set search_path=public as $$
 update public.notifications set read_at=coalesce(read_at,now())
 where id=p_notification_id and user_id=auth.uid();
$$;
create or replace function public.delete_notification(p_notification_id uuid)
returns void language sql security definer set search_path=public as $$
 delete from public.notifications where id=p_notification_id and user_id=auth.uid();
$$;
create or replace function public.mark_notifications_read()
returns void language sql security definer set search_path=public as $$
 update public.notifications set read_at=coalesce(read_at,now()) where user_id=auth.uid() and read_at is null;
$$;
revoke all on function public.get_notification_feed(),public.mark_notification_read(uuid),public.delete_notification(uuid),public.mark_notifications_read() from public,anon;
grant execute on function public.get_notification_feed(),public.mark_notification_read(uuid),public.delete_notification(uuid),public.mark_notifications_read() to authenticated;

do $$ begin
 alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; when undefined_object then null; end $$;

-- Avoid duplicate follow alerts when the same pending/accepted relationship is submitted again.
create or replace function public.follow_user(target_username text)
returns jsonb language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid; v_private boolean; v_status text; v_old_status text; v_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id,is_private into v_target,v_private from public.profiles where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 if v_target=auth.uid() then raise exception 'لا يمكنك متابعة حسابك الشخصي.'; end if;
 select status into v_old_status from public.follows where follower_id=auth.uid() and following_id=v_target for update;
 v_status:=case when coalesce(v_private,false) then 'pending' else 'accepted' end;
 insert into public.follows(follower_id,following_id,status) values(auth.uid(),v_target,v_status)
 on conflict(follower_id,following_id) do update set status=case when follows.status='accepted' then 'accepted' else excluded.status end
 returning id,status into v_id,v_status;
 if v_old_status is distinct from v_status then
   insert into public.notifications(user_id,actor_id,kind)
   values(v_target,auth.uid(),case when v_status='pending' then 'follow_request' else 'new_follower' end);
 end if;
 return jsonb_build_object('status',v_status,'relationship_id',v_id);
end; $$;
