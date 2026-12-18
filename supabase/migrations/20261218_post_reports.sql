-- Reports submitted against posts from the post viewer menu.
create table if not exists public.post_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  reason text not null check (reason in ('محتوى مسيء','سبام','حقوق نشر','أخرى')),
  details text not null default '',
  status text not null default 'pending' check (status in ('pending','reviewed','dismissed','actioned')),
  created_at timestamptz not null default now(),
  constraint post_reports_reporter_post_unique unique (reporter_id, post_id)
);
alter table public.post_reports enable row level security;
grant insert, select on public.post_reports to authenticated;
drop policy if exists "users submit own post reports" on public.post_reports;
create policy "users submit own post reports" on public.post_reports
 for insert to authenticated with check (reporter_id = (select auth.uid()));
drop policy if exists "admins review post reports" on public.post_reports;
create policy "admins review post reports" on public.post_reports
 for select to authenticated using (is_admin());
