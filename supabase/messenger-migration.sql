-- Luvora Messenger: private one-to-one messages, media and realtime.
create table if not exists public.direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text,
  media_path text,
  media_type text,
  media_name text,
  reply_to_id uuid references public.direct_messages(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  deleted_at timestamptz,
  constraint direct_messages_not_self check (sender_id <> recipient_id),
  constraint direct_messages_content_check check (
    (body is not null and length(btrim(body)) > 0) or media_path is not null or deleted_at is not null
  )
);
create index if not exists direct_messages_sender_created_idx on public.direct_messages(sender_id, created_at desc);
create index if not exists direct_messages_recipient_created_idx on public.direct_messages(recipient_id, created_at desc);
create index if not exists direct_messages_reply_idx on public.direct_messages(reply_to_id);
alter table public.direct_messages enable row level security;
drop policy if exists "participants read direct messages" on public.direct_messages;
create policy "participants read direct messages" on public.direct_messages
 for select to authenticated using (auth.uid() = sender_id or auth.uid() = recipient_id);
drop policy if exists "sender inserts direct messages" on public.direct_messages;
create policy "sender inserts direct messages" on public.direct_messages
 for insert to authenticated with check (
   auth.uid() = sender_id and sender_id <> recipient_id
   and exists(select 1 from public.profiles p where p.id = recipient_id)
 );
revoke all on public.direct_messages from anon;\ngrant select, insert on public.direct_messages to authenticated;\nrevoke update, delete on public.direct_messages from anon, authenticated;

create or replace function public.luvora_mark_messages_read(p_other_user uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or p_other_user = auth.uid() then raise exception 'Invalid conversation'; end if;
  update public.direct_messages set read_at = now()
   where recipient_id = auth.uid() and sender_id = p_other_user and read_at is null and deleted_at is null;
end; $$;
revoke all on function public.luvora_mark_messages_read(uuid) from public;
grant execute on function public.luvora_mark_messages_read(uuid) to authenticated;

create or replace function public.luvora_delete_message(p_message_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  update public.direct_messages
    set body = null, media_path = null, media_type = null, media_name = null, deleted_at = now()
    where id = p_message_id and sender_id = auth.uid() and deleted_at is null;
  if not found then raise exception 'Message not found or not yours'; end if;
end; $$;
revoke all on function public.luvora_delete_message(uuid) from public;
grant execute on function public.luvora_delete_message(uuid) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('luvora-chat-media','luvora-chat-media',false,52428800,
 array['image/jpeg','image/png','image/webp','image/gif','audio/webm','audio/ogg','audio/mpeg','audio/mp4','audio/aac','audio/wav','audio/x-wav','video/mp4','video/webm','application/pdf','text/plain'])
on conflict(id) do update set public=false, file_size_limit=52428800;
drop policy if exists "chat users upload own media" on storage.objects;
create policy "chat users upload own media" on storage.objects for insert to authenticated
 with check (bucket_id='luvora-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "chat participants read media" on storage.objects;
create policy "chat participants read media" on storage.objects for select to authenticated
 using (
  bucket_id='luvora-chat-media' and (
   (storage.foldername(name))[1]=auth.uid()::text or exists(
    select 1 from public.direct_messages m
    where m.media_path=name and (m.sender_id=auth.uid() or m.recipient_id=auth.uid())
   )
  )
 );
drop policy if exists "chat owners delete own media" on storage.objects;
create policy "chat owners delete own media" on storage.objects for delete to authenticated
 using (bucket_id='luvora-chat-media' and (storage.foldername(name))[1]=auth.uid()::text);

do $$ begin
  alter publication supabase_realtime add table public.direct_messages;
exception when duplicate_object then null;
when undefined_object then null;
end $$;
