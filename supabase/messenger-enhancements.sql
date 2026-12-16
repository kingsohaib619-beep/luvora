-- Luvora Messenger enhancements: reactions and last-seen presence.
create table if not exists public.luvora_message_reactions (
 id uuid primary key default gen_random_uuid(),
 message_id uuid not null references public.direct_messages(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 emoji text not null check (char_length(emoji) between 1 and 16),
 created_at timestamptz not null default now(),
 unique(message_id,user_id,emoji)
);
alter table public.luvora_message_reactions drop constraint if exists luvora_message_reactions_emoji_check;
alter table public.luvora_message_reactions add constraint luvora_message_reactions_emoji_check check (char_length(emoji) between 1 and 16);
alter table public.luvora_message_reactions enable row level security;
drop policy if exists "chat participants read reactions" on public.luvora_message_reactions;
create policy "chat participants read reactions" on public.luvora_message_reactions
 for select to authenticated using (exists(select 1 from public.direct_messages m where m.id=message_id and (m.sender_id=auth.uid() or m.recipient_id=auth.uid())));
drop policy if exists "chat participants add own reactions" on public.luvora_message_reactions;
create policy "chat participants add own reactions" on public.luvora_message_reactions
 for insert to authenticated with check (user_id=auth.uid() and exists(select 1 from public.direct_messages m where m.id=message_id and m.deleted_at is null and (m.sender_id=auth.uid() or m.recipient_id=auth.uid())));
drop policy if exists "users remove own reactions" on public.luvora_message_reactions;
create policy "users remove own reactions" on public.luvora_message_reactions
 for delete to authenticated using (user_id=auth.uid() and exists(select 1 from public.direct_messages m where m.id=message_id and (m.sender_id=auth.uid() or m.recipient_id=auth.uid())));
grant select,insert,delete on public.luvora_message_reactions to authenticated;

create table if not exists public.luvora_user_presence (
 user_id uuid primary key references auth.users(id) on delete cascade,
 last_seen_at timestamptz not null default now()
);
alter table public.luvora_user_presence enable row level security;
drop policy if exists "authenticated read user presence" on public.luvora_user_presence;
create policy "authenticated read user presence" on public.luvora_user_presence
 for select to authenticated using (true);
drop policy if exists "users update own presence" on public.luvora_user_presence;
create policy "users update own presence" on public.luvora_user_presence
 for insert to authenticated with check (user_id=auth.uid());
drop policy if exists "users refresh own presence" on public.luvora_user_presence;
create policy "users refresh own presence" on public.luvora_user_presence
 for update to authenticated using (user_id=auth.uid()) with check (user_id=auth.uid());
grant select,insert,update on public.luvora_user_presence to authenticated;

do $$ begin
 alter publication supabase_realtime add table public.luvora_message_reactions;
exception when duplicate_object then null; when undefined_object then null; end $$;
