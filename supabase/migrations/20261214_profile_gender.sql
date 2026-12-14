-- Luvora profile gender and public profile card
alter table public.profiles
  add column if not exists gender text
  check (gender in ('male','female') or gender is null);

grant select, update on public.profiles to authenticated;
drop policy if exists "users update own profile" on public.profiles;
create policy "users update own profile" on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());
