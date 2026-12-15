-- Luvora v2 schema. Run the complete file in Supabase SQL Editor.
create extension if not exists pgcrypto;
create table if not exists public.profiles(
 id uuid primary key references auth.users(id) on delete cascade,
 email text,
 role text not null default 'user' check(role in ('user','admin')),
 created_at timestamptz not null default now()
);
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into public.profiles(id,email) values(new.id,new.email) on conflict(id) do nothing; return new; end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();
create table if not exists public.templates(
 id uuid primary key default gen_random_uuid(), name text not null, category text not null,
 description text, emoji text default '♡', accent text default '#d78ca8',
 is_active boolean not null default true, created_by uuid references auth.users(id), created_at timestamptz not null default now()
);
create table if not exists public.gifts(
 id uuid primary key default gen_random_uuid(), slug text unique not null,
 owner_id uuid not null references auth.users(id) on delete cascade,
 template_id uuid references public.templates(id) on delete set null,
 template_key text,
 recipient text not null, sender text, title text not null, message text not null,
 accent text default '#d78ca8', effects boolean default true,
 media jsonb not null default '[]'::jsonb, music_url text,
 created_at timestamptz not null default now()
);
create table if not exists public.template_uploads(
 id uuid primary key default gen_random_uuid(), name text not null,
 storage_path text not null, manifest jsonb not null,
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 uploaded_by uuid not null references auth.users(id), created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
alter table public.templates enable row level security;
alter table public.gifts enable row level security;
alter table public.template_uploads enable row level security;
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.profiles where id=auth.uid() and role='admin'); $$;
drop policy if exists "profiles read own" on public.profiles;
create policy "profiles read own" on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
drop policy if exists "active templates public" on public.templates;
create policy "active templates public" on public.templates for select to anon,authenticated using(is_active or public.is_admin());
drop policy if exists "admin manages templates" on public.templates;
create policy "admin manages templates" on public.templates for all to authenticated using(public.is_admin()) with check(public.is_admin());
drop policy if exists "gift owner all" on public.gifts;
create policy "gift owner all" on public.gifts for all to authenticated using(owner_id=auth.uid() or public.is_admin()) with check(owner_id=auth.uid() or public.is_admin());
drop policy if exists "public read gifts by slug" on public.gifts;
-- Do not grant anonymous table-wide SELECT: public pages use the slug-only RPC below.
revoke all on public.gifts from anon;
create or replace function public.get_public_gift(p_slug text)
returns jsonb language sql stable security definer set search_path=public as $$
 select to_jsonb(g) from public.gifts g where g.slug=p_slug limit 1;
$$;
revoke all on function public.get_public_gift(text) from public;
grant execute on function public.get_public_gift(text) to anon, authenticated;
drop policy if exists "admin reads template uploads" on public.template_uploads;
create policy "admin reads template uploads" on public.template_uploads for select to authenticated using(public.is_admin());
drop policy if exists "admin manages template uploads" on public.template_uploads;
create policy "admin manages template uploads" on public.template_uploads for all to authenticated using(public.is_admin()) with check(public.is_admin());
-- Storage buckets
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
 ('gift-media','gift-media',true,52428800,array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/ogg','audio/wav']),
 ('template-zips','template-zips',false,20971520,array['application/zip','application/x-zip-compressed'])
on conflict(id) do nothing;
drop policy if exists "owners upload gift media" on storage.objects;
create policy "owners upload gift media" on storage.objects for insert to authenticated with check(bucket_id='gift-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "public reads gift media" on storage.objects;
create policy "public reads gift media" on storage.objects for select to public using(bucket_id='gift-media');
drop policy if exists "owners delete gift media" on storage.objects;
create policy "owners delete gift media" on storage.objects for delete to authenticated using(bucket_id='gift-media' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists "admins upload template zips" on storage.objects;
create policy "admins upload template zips" on storage.objects for insert to authenticated with check(bucket_id='template-zips' and public.is_admin());
drop policy if exists "admins read template zips" on storage.objects;
create policy "admins read template zips" on storage.objects for select to authenticated using(bucket_id='template-zips' and public.is_admin());
-- After creating your account, replace the email below with your own email, then run this statement separately:
-- update public.profiles set role='admin' where email='YOUR-EMAIL@example.com';

-- Safe upgrade for databases created before template_key was added.
alter table public.gifts add column if not exists template_key text;


-- Prevent public clients from promoting themselves or changing account roles.
create or replace function public.prevent_client_role_escalation()
returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and new.role is distinct from old.role then
    raise exception 'Changing account roles is restricted to trusted administrators.';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_profile_role on public.profiles;
create trigger protect_profile_role
before update of role on public.profiles
for each row execute function public.prevent_client_role_escalation();
