-- Keep existing PostgREST RPC names while moving privileged implementations
-- out of the exposed public schema. Public wrappers execute as INVOKER.
grant usage on schema luvora_private to authenticated, service_role;

do $migration$
declare
  r record;
  v_call_args text;
  v_call text;
  v_volatility text;
begin
  for r in
    select p.oid, p.proname,
      pg_get_function_identity_arguments(p.oid) as identity_args,
      pg_get_function_arguments(p.oid) as full_args,
      pg_get_function_result(p.oid) as result_type,
      p.pronargs, p.proretset, p.provolatile
    from pg_proc p
    join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.prosecdef
      and has_function_privilege('authenticated',p.oid,'execute')
    order by p.proname,p.oid
  loop
    select coalesce(string_agg('$'||g.i::text,', ' order by g.i),'')
    into v_call_args from generate_series(1,r.pronargs) as g(i);

    if r.proretset then
      v_call := format('select * from luvora_private.%I(%s)',r.proname,v_call_args);
    else
      v_call := format('select luvora_private.%I(%s)',r.proname,v_call_args);
    end if;

    v_volatility := case r.provolatile when 'i' then 'immutable' when 's' then 'stable' else 'volatile' end;

    execute format('alter function public.%I(%s) set schema luvora_private',r.proname,r.identity_args);
    execute format(
      'create or replace function public.%I(%s) returns %s language sql %s security invoker set search_path=pg_catalog,public,auth,luvora_private as $wrapper$ %s; $wrapper$',
      r.proname,r.full_args,r.result_type,v_volatility,v_call
    );
    execute format('revoke all on function public.%I(%s) from public,anon',r.proname,r.identity_args);
    execute format('grant execute on function public.%I(%s) to authenticated,service_role',r.proname,r.identity_args);
    execute format('revoke all on function luvora_private.%I(%s) from public,anon',r.proname,r.identity_args);
    execute format('grant execute on function luvora_private.%I(%s) to authenticated,service_role',r.proname,r.identity_args);
  end loop;
end;
$migration$;
