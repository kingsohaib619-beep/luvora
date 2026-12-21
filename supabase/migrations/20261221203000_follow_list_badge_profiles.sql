-- Luvora: include current public badge state in follower/following lists.
-- Keep the existing private SECURITY DEFINER implementation and privacy checks.
-- Do not expose profiles.role or alter RLS policies.
create or replace function luvora_private.get_follow_list(target_username text, list_kind text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $function$
declare
  v_target uuid;
  v_private boolean;
  v_can_view boolean;
  v_result jsonb;
begin
  if list_kind not in ('followers', 'following') then
    raise exception 'نوع القائمة غير صالح.';
  end if;

  select id, is_private
    into v_target, v_private
  from public.profiles
  where lower(username) = lower(trim(both '@' from target_username))
  limit 1;

  if v_target is null then return '[]'::jsonb; end if;

  select not coalesce(v_private, false)
      or auth.uid() = v_target
      or exists (
        select 1 from public.follows
        where follower_id = auth.uid()
          and following_id = v_target
          and status = 'accepted'
      )
    into v_can_view;

  if not coalesce(v_can_view, false) then
    raise exception 'هذه القائمة متاحة للمتابعين فقط.';
  end if;

  if list_kind = 'followers' then
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'verified', p.verified,
      'is_admin', p.is_admin
    ) order by f.created_at desc), '[]'::jsonb)
    into v_result
    from public.follows f
    join public.public_profiles p on p.id = f.follower_id
    where f.following_id = v_target and f.status = 'accepted';
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'verified', p.verified,
      'is_admin', p.is_admin
    ) order by f.created_at desc), '[]'::jsonb)
    into v_result
    from public.follows f
    join public.public_profiles p on p.id = f.following_id
    where f.follower_id = v_target and f.status = 'accepted';
  end if;

  return v_result;
end;
$function$;

-- Preserve the existing public RPC wrapper.
create or replace function public.get_follow_list(target_username text, list_kind text)
returns jsonb
language sql
stable
set search_path to 'pg_catalog', 'public', 'auth', 'luvora_private'
as $function$
  select luvora_private.get_follow_list($1, $2);
$function$;
