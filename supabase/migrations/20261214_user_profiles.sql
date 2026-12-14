-- Luvora: personal user profiles
alter table public.profiles
  add column if not exists display_name text not null default '',
  add column if not exists bio text not null default '',
  add column if not exists avatar_url text,
  add column if not exists updated_at timestamptz not null default now();

drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

grant select, update on public.profiles to authenticated;
