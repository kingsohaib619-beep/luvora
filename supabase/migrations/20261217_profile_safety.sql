-- Luvora profile safety: user blocking and profile reports
create table if not exists public.profile_blocks (
 id uuid primary key default gen_random_uuid(),
 blocker_id uuid not null references auth.users(id) on delete cascade,
 blocked_id uuid not null references auth.users(id) on delete cascade,
 created_at timestamptz not null default now(),
 constraint profile_blocks_not_self check (blocker_id <> blocked_id),
 constraint profile_blocks_unique unique (blocker_id,blocked_id)
);
create index if not exists profile_blocks_blocked_idx on public.profile_blocks(blocked_id,blocker_id);

create table if not exists public.profile_reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references auth.users(id) on delete cascade,
 reported_id uuid not null references auth.users(id) on delete cascade,
 reason text not null check (reason in ('spam','harassment','inappropriate','fake','other')),
 details text not null default '' check (char_length(details) <= 1000),
 status text not null default 'pending' check (status in ('pending','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now(),
 constraint profile_reports_not_self check (reporter_id <> reported_id)
);
create index if not exists profile_reports_status_created_idx on public.profile_reports(status,created_at desc);

alter table public.profile_blocks enable row level security;
alter table public.profile_reports enable row level security;
revoke all on public.profile_blocks,public.profile_reports from anon,authenticated;
grant select on public.profile_reports to authenticated;
drop policy if exists "admins can review profile reports" on public.profile_reports;
create policy "admins can review profile reports" on public.profile_reports
 for select to authenticated using (public.is_admin());

create or replace function public.get_profile_safety_status(target_username text)
returns jsonb language plpgsql stable security definer set search_path=public,auth as $$
declare v_target uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id into v_target from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then return null; end if;
 return jsonb_build_object(
  'is_self',v_target=auth.uid(),
  'blocked_by_me',exists(select 1 from public.profile_blocks where blocker_id=auth.uid() and blocked_id=v_target),
  'blocked_me',exists(select 1 from public.profile_blocks where blocker_id=v_target and blocked_id=auth.uid())
 );
end; $$;

create or replace function public.block_profile(target_username text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id into v_target from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 if v_target=auth.uid() then raise exception 'لا يمكنك حظر نفسك.'; end if;
 insert into public.profile_blocks(blocker_id,blocked_id) values(auth.uid(),v_target)
 on conflict(blocker_id,blocked_id) do nothing;
 delete from public.follows where (follower_id=auth.uid() and following_id=v_target) or (follower_id=v_target and following_id=auth.uid());
end; $$;

create or replace function public.unblock_profile(target_username text)
returns void language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id into v_target from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 delete from public.profile_blocks where blocker_id=auth.uid() and blocked_id=v_target;
end; $$;

create or replace function public.report_profile(target_username text,report_reason text,report_details text default '')
returns uuid language plpgsql security definer set search_path=public,auth as $$
declare v_target uuid; v_report uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول أولاً.' using errcode='42501'; end if;
 select id into v_target from public.profiles
 where lower(username)=lower(trim(both '@' from target_username)) limit 1;
 if v_target is null then raise exception 'لم يتم العثور على المستخدم.'; end if;
 if v_target=auth.uid() then raise exception 'لا يمكنك الإبلاغ عن حسابك.'; end if;
 if report_reason not in ('spam','harassment','inappropriate','fake','other') then raise exception 'سبب الإبلاغ غير صالح.'; end if;
 insert into public.profile_reports(reporter_id,reported_id,reason,details)
 values(auth.uid(),v_target,report_reason,left(coalesce(report_details,''),1000)) returning id into v_report;
 return v_report;
end; $$;

revoke all on function public.get_profile_safety_status(text),public.block_profile(text),public.unblock_profile(text),public.report_profile(text,text,text) from public,anon;
grant execute on function public.get_profile_safety_status(text),public.block_profile(text),public.unblock_profile(text),public.report_profile(text,text,text) to authenticated;
