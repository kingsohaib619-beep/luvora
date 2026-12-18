-- Luvora security and integrity fixes (2026-12-19)
-- Idempotent migration. Apply after the existing schema and timestamped migrations.

-- Restrict direct profile-row access to the account owner and administrators.
alter table public.profiles enable row level security;
drop policy if exists "authenticated users can view profiles" on public.profiles;
drop policy if exists "profiles read own" on public.profiles;
drop policy if exists "profiles update own" on public.profiles;
drop policy if exists "users update own profile" on public.profiles;
drop policy if exists "profiles read self or admins" on public.profiles;
drop policy if exists "profiles update own row" on public.profiles;
create policy "profiles read self or admins"
on public.profiles for select to authenticated
using (id = (select auth.uid()) or public.is_admin());
create policy "profiles update own row"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

-- Column-level UPDATE: no client writes to email, role, verified, banned_until or id.
revoke update on table public.profiles from authenticated, anon, public;
revoke update (id, email, role, verified, banned_until)
  on table public.profiles from authenticated, anon, public;
grant update (
  display_name, bio, avatar_url, gender, cover_url, username,
  is_private, profile_music_url, profile_music_title, updated_at
) on table public.profiles to authenticated;
grant select on table public.profiles to authenticated;

-- Defense in depth: sensitive account flags cannot be changed by a non-admin client,
-- even if a broad UPDATE grant is accidentally reintroduced later.
create or replace function public.prevent_client_profile_privilege_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.email is distinct from old.email
      or new.role is distinct from old.role
      or new.verified is distinct from old.verified
      or new.banned_until is distinct from old.banned_until then
      raise exception 'تغيير بيانات الصلاحيات والحساب محصور بالإدارة.'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$;
drop trigger if exists protect_profile_role on public.profiles;
drop trigger if exists protect_profile_privileged_fields on public.profiles;
create trigger protect_profile_privileged_fields
before update of email, role, verified, banned_until on public.profiles
for each row execute function public.prevent_client_profile_privilege_escalation();
revoke all on function public.prevent_client_profile_privilege_escalation() from public;

-- Canonical safe public profile projection.
create or replace view public.public_profiles
with (security_barrier = true) as
select
  p.username,
  p.display_name,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.bio else null::text end as bio,
  p.avatar_url,
  p.gender,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.cover_url else null::text end as cover_url,
  p.verified,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.profile_music_url else null::text end as profile_music_url,
  case when not coalesce(p.is_private, false) or p.id = auth.uid()
    or exists (select 1 from public.follows f where f.follower_id = auth.uid()
      and f.following_id = p.id and f.status = 'accepted')
    then p.profile_music_title else null::text end as profile_music_title,
  (p.role = 'admin') as is_admin,
  p.is_private,
  p.id
from public.profiles p
where p.username is not null and p.username <> '';
revoke all on public.public_profiles from anon;
grant select on public.public_profiles to authenticated;

-- Public gift endpoint returns only fields needed by the recipient page.
create or replace function public.get_public_gift(p_slug text)
returns jsonb language sql stable security definer set search_path = public
as $$
  select jsonb_build_object(
    'recipient',g.recipient,'sender',g.sender,'title',g.title,'message',g.message,
    'accent',g.accent,'effects',g.effects,'media',g.media,'music_url',g.music_url,
    'template_key',g.template_key,'template_id',g.template_id
  )
  from public.gifts g where g.slug = p_slug limit 1;
$$;
revoke all on function public.get_public_gift(text) from public;
grant execute on function public.get_public_gift(text) to anon, authenticated;

-- Public visitors read a safe projection; authenticated owners retain full access
-- to their own row through the owners-manage policy on link_pages.
drop policy if exists "public reads published link pages" on public.link_pages;
revoke select on table public.link_pages from anon, public;
grant select, insert, update, delete on table public.link_pages to authenticated;

create or replace view public.public_link_pages
with (security_barrier = true) as
select slug, display_name, bio, avatar_url, theme, button_style, links, is_published
from public.link_pages
where is_published = true;
revoke all on public.public_link_pages from public;
grant select on public.public_link_pages to anon, authenticated;


-- Username availability check used by signup; returns no profile data.
create or replace function public.is_username_available(p_username text)
returns boolean language sql stable security definer set search_path = public
as $$
  select case when p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then false
    else not exists (select 1 from public.profiles p where lower(p.username)=lower(p_username)) end;
$$;
revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

-- Explicit media allow-list includes iPhone QuickTime video and WebM audio.
update storage.buckets set allowed_mime_types = array[
 'image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime',
 'audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav','audio/x-wav','audio/webm'
] where id='gift-media';
