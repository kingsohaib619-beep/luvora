-- Luvora: temporary 24-hour user suspension.
-- Run this migration once in Supabase Dashboard > SQL Editor.
alter table public.profiles add column if not exists banned_until timestamptz;

create or replace function public.admin_set_user_ban(target_user_id uuid, ban_hours integer)
returns timestamptz
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  until_at timestamptz;
  target_role text;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can suspend users.';
  end if;

  if target_user_id = auth.uid() then
    raise exception 'You cannot suspend your own administrator account.';
  end if;

  if ban_hours not in (0, 24) then
    raise exception 'Only a 24-hour suspension or an early unban is allowed.';
  end if;

  select role into target_role from public.profiles where id = target_user_id;
  if target_role is null then
    raise exception 'User not found.';
  end if;
  if target_role = 'admin' then
    raise exception 'Administrator accounts cannot be suspended from this control.';
  end if;

  until_at := case when ban_hours = 24 then now() + interval '24 hours' else null end;

  update public.profiles
    set banned_until = until_at
    where id = target_user_id;

  -- Supabase Auth also observes auth.users.banned_until during authentication.
  update auth.users
    set banned_until = until_at
    where id = target_user_id;

  return until_at;
end;
$$;

revoke all on function public.admin_set_user_ban(uuid, integer) from public;
grant execute on function public.admin_set_user_ban(uuid, integer) to authenticated;
