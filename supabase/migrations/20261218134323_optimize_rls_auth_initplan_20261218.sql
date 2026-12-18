-- Optimize RLS policies by evaluating auth.uid() once per statement.
-- Preserve every policy's name, command, role list, permissiveness, and predicates.
DO $$
DECLARE
  p record;
  v_qual text;
  v_check text;
  v_roles text;
  v_sql text;
  v_marker constant text := '__LUVORA_AUTH_UID_SELECT_9F2A__';
BEGIN
  FOR p IN
    SELECT *
    FROM pg_policies
    WHERE schemaname = 'public'
      AND (
        (coalesce(qual, '') ~* 'auth\.uid\s*\(' AND coalesce(qual, '') !~* '\(\s*select\s+auth\.uid')
        OR
        (coalesce(with_check, '') ~* 'auth\.uid\s*\(' AND coalesce(with_check, '') !~* '\(\s*select\s+auth\.uid')
      )
  LOOP
    v_qual := p.qual;
    v_check := p.with_check;
    v_roles := array_to_string(p.roles, ', ');

    IF v_qual IS NOT NULL THEN
      v_qual := regexp_replace(v_qual, 'select\s+auth\.uid\s*\(\)', v_marker, 'gi');
      v_qual := regexp_replace(v_qual, 'auth\.uid\s*\(\)', '(select auth.uid())', 'gi');
      v_qual := replace(v_qual, v_marker, 'select auth.uid()');
    END IF;

    IF v_check IS NOT NULL THEN
      v_check := regexp_replace(v_check, 'select\s+auth\.uid\s*\(\)', v_marker, 'gi');
      v_check := regexp_replace(v_check, 'auth\.uid\s*\(\)', '(select auth.uid())', 'gi');
      v_check := replace(v_check, v_marker, 'select auth.uid()');
    END IF;

    EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, p.schemaname, p.tablename);

    v_sql := format(
      'CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s',
      p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd, v_roles
    );

    IF v_qual IS NOT NULL THEN
      v_sql := v_sql || format(' USING (%s)', v_qual);
    END IF;

    IF v_check IS NOT NULL THEN
      v_sql := v_sql || format(' WITH CHECK (%s)', v_check);
    END IF;

    EXECUTE v_sql;
  END LOOP;
END
$$;