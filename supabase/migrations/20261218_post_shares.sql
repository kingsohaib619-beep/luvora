-- Track share actions from the Home News Feed.
create table if not exists public.post_shares (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.post_shares enable row level security;
grant select, insert on public.post_shares to authenticated;
drop policy if exists "read shares on visible posts" on public.post_shares;
create policy "read shares on visible posts" on public.post_shares
 for select to authenticated
 using (exists (select 1 from public.posts p where p.id=post_shares.post_id));
drop policy if exists "users record own post shares" on public.post_shares;
create policy "users record own post shares" on public.post_shares
 for insert to authenticated
 with check (user_id=(select auth.uid()) and exists (select 1 from public.posts p where p.id=post_shares.post_id));
create index if not exists post_shares_post_created_idx on public.post_shares(post_id,created_at desc);
