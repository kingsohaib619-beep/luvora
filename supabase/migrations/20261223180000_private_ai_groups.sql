-- Private administrator-only AI group conversations for Luvora.
create table if not exists public.luvora_ai_groups (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 80),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.luvora_ai_group_members (
 group_id uuid not null references public.luvora_ai_groups(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 member_type text not null check (member_type in ('admin','ai')),
 added_at timestamptz not null default now(),
 primary key (group_id,user_id)
);
create table if not exists public.luvora_ai_group_messages (
 id uuid primary key default gen_random_uuid(),
 group_id uuid not null references public.luvora_ai_groups(id) on delete cascade,
 sender_id uuid not null references auth.users(id) on delete cascade,
 body text not null check (char_length(btrim(body)) between 1 and 5000),
 created_at timestamptz not null default now()
);
create index if not exists luvora_ai_group_messages_group_created_idx
 on public.luvora_ai_group_messages(group_id,created_at desc);
alter table public.luvora_ai_groups enable row level security;
alter table public.luvora_ai_group_members enable row level security;
alter table public.luvora_ai_group_messages enable row level security;
drop policy if exists "owner reads own ai groups" on public.luvora_ai_groups;
create policy "owner reads own ai groups" on public.luvora_ai_groups
 for select to authenticated using (owner_id=auth.uid() and public.is_admin());
drop policy if exists "owner manages own ai groups" on public.luvora_ai_groups;
create policy "owner manages own ai groups" on public.luvora_ai_groups
 for all to authenticated using (owner_id=auth.uid() and public.is_admin())
 with check (owner_id=auth.uid() and public.is_admin());
drop policy if exists "owner reads own ai group members" on public.luvora_ai_group_members;
create policy "owner reads own ai group members" on public.luvora_ai_group_members
 for select to authenticated using (exists(select 1 from public.luvora_ai_groups g
  where g.id=group_id and g.owner_id=auth.uid() and public.is_admin()));
drop policy if exists "owner manages own ai group members" on public.luvora_ai_group_members;
create policy "owner manages own ai group members" on public.luvora_ai_group_members
 for all to authenticated using (exists(select 1 from public.luvora_ai_groups g
  where g.id=group_id and g.owner_id=auth.uid() and public.is_admin()))
 with check (exists(select 1 from public.luvora_ai_groups g
  where g.id=group_id and g.owner_id=auth.uid() and public.is_admin()));
drop policy if exists "owner reads own ai group messages" on public.luvora_ai_group_messages;
create policy "owner reads own ai group messages" on public.luvora_ai_group_messages
 for select to authenticated using (exists(select 1 from public.luvora_ai_groups g
  where g.id=group_id and g.owner_id=auth.uid() and public.is_admin()));
drop policy if exists "owner sends own ai group messages" on public.luvora_ai_group_messages;
create policy "owner sends own ai group messages" on public.luvora_ai_group_messages
 for insert to authenticated with check (sender_id=auth.uid() and exists(
  select 1 from public.luvora_ai_groups g where g.id=group_id
  and g.owner_id=auth.uid() and public.is_admin()));
revoke all on public.luvora_ai_groups,public.luvora_ai_group_members,public.luvora_ai_group_messages from anon,public;
grant select,insert,update,delete on public.luvora_ai_groups,public.luvora_ai_group_members to authenticated;
grant select,insert on public.luvora_ai_group_messages to authenticated;

create or replace function public.luvora_create_ai_group(p_name text,p_bot_user_ids uuid[])
returns uuid language plpgsql security definer set search_path=public as $$
declare v_group_id uuid; v_bot_count integer;
begin
 if auth.uid() is null or not public.is_admin() then
  raise exception 'Only the administrator can create private AI groups.' using errcode='42501';
 end if;
 if char_length(btrim(coalesce(p_name,''))) not between 1 and 80 then
  raise exception 'Group name must be between 1 and 80 characters.';
 end if;
 if coalesce(cardinality(p_bot_user_ids),0)>30 then raise exception 'Too many AI members.'; end if;
 select count(*) into v_bot_count from public.ai_bots b
 where b.user_id=any(coalesce(p_bot_user_ids,'{}'::uuid[])) and b.is_active=true;
 if v_bot_count<>coalesce(cardinality(p_bot_user_ids),0) then
  raise exception 'One or more selected AI accounts are unavailable or inactive.';
 end if;
 insert into public.luvora_ai_groups(owner_id,name) values(auth.uid(),btrim(p_name))
 returning id into v_group_id;
 insert into public.luvora_ai_group_members(group_id,user_id,member_type)
 values(v_group_id,auth.uid(),'admin');
 insert into public.luvora_ai_group_members(group_id,user_id,member_type)
 select v_group_id,b.user_id,'ai' from public.ai_bots b
 where b.user_id=any(coalesce(p_bot_user_ids,'{}'::uuid[])) and b.is_active=true
 on conflict do nothing;
 return v_group_id;
end; $$;
revoke all on function public.luvora_create_ai_group(text,uuid[]) from public,anon;
grant execute on function public.luvora_create_ai_group(text,uuid[]) to authenticated;

do $$ begin
 alter publication supabase_realtime add table public.luvora_ai_group_messages;
exception when duplicate_object then null; when undefined_object then null; end $$;
