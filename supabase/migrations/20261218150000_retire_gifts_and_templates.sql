-- Retire the legacy gift/template product while preserving existing records for audit/backup.
-- No user-generated gift rows or storage objects are deleted by this migration.
revoke all on table public.gifts, public.templates, public.template_uploads from anon, authenticated;

revoke all on function public.get_public_gift(text) from public, anon, authenticated;
drop function if exists public.get_public_gift(text);

drop policy if exists "active templates public" on public.templates;
drop policy if exists "admin manages templates" on public.templates;
drop policy if exists "gift owner all" on public.gifts;
drop policy if exists "admin reads template uploads" on public.template_uploads;
drop policy if exists "admin manages template uploads" on public.template_uploads;

drop policy if exists "admins upload template zips" on storage.objects;
drop policy if exists "admins read template zips" on storage.objects;

-- Keep gift-media bucket: profile avatars/covers/music still use it.
-- Keep legacy tables and objects intact; physical deletion requires a separate,
-- explicitly approved data-retention decision after backups and dependency checks.
