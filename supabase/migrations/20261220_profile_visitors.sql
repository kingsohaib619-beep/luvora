-- Reciprocal Luvora profile visitors
-- Each visitor is shown to the profile owner; repeated visits update the latest timestamp.
create table if not exists public.profile_visits (
  profile_id uuid not null references auth.users(id) on delete cascade,
  visitor_id uuid not null references auth.users(id) on delete cascade,
  visited_at timestamptz not null default now(),
  primary key (profile_id, visitor_id),
  constraint profile_visits_not_self check (profile_id <> visitor_id)
);
create index if not exists profile_visits_profile_recent_idx on public.profile_visits(profile_id, visited_at desc);
alter table public.profile_visits enable row level security;
revoke all on table public.profile_visits from public, anon, authenticated;
drop policy if exists "profile owners read visits" on public.profile_visits;
create policy "profile owners read visits" on public.profile_visits for select to authenticated using (profile_id = (select auth.uid()));

create or replace function public.record_profile_visit(p_profile_id uuid)
returns boolean language plpgsql security definer set search_path = public, auth as $$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 if p_profile_id is null or p_profile_id=auth.uid() then return false; end if;
 if not exists(select 1 from public.profiles p where p.id=p_profile_id) then return false; end if;
 if exists(select 1 from public.profile_blocks b where
   (b.blocker_id=auth.uid() and b.blocked_id=p_profile_id) or
   (b.blocker_id=p_profile_id and b.blocked_id=auth.uid())) then return false; end if;
 insert into public.profile_visits(profile_id,visitor_id,visited_at)
 values(p_profile_id,auth.uid(),now())
 on conflict(profile_id,visitor_id) do update set visited_at=excluded.visited_at;
 return true;
end; $$;

create or replace function public.get_profile_visitors(p_limit integer default 50)
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_uid uuid:=auth.uid(); v_result jsonb;
begin
 if v_uid is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select coalesce(jsonb_agg(jsonb_build_object(
  'id',x.visitor_id,'username',x.username,'display_name',x.display_name,
  'avatar_url',x.avatar_url,'verified',x.verified,'is_admin',x.is_admin,'visited_at',x.visited_at
 ) order by x.visited_at desc),'[]'::jsonb) into v_result
 from (
  select v.visitor_id,p.username,p.display_name,p.avatar_url,p.verified,(p.role='admin') as is_admin,v.visited_at
  from public.profile_visits v join public.profiles p on p.id=v.visitor_id
  where v.profile_id=v_uid and not exists(select 1 from public.profile_blocks b where
   (b.blocker_id=v_uid and b.blocked_id=v.visitor_id) or (b.blocker_id=v.visitor_id and b.blocked_id=v_uid))
  order by v.visited_at desc limit greatest(1,least(coalesce(p_limit,50),100))
 ) x;
 return v_result;
end; $$;
revoke all on function public.record_profile_visit(uuid) from public,anon,authenticated;
grant execute on function public.record_profile_visit(uuid) to authenticated;
revoke all on function public.get_profile_visitors(integer) from public,anon,authenticated;
grant execute on function public.get_profile_visitors(integer) to authenticated;
