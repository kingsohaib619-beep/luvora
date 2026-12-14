-- Luvora: personal link pages for every registered user
create table if not exists public.link_pages (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references auth.users(id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  theme text not null default 'midnight' check (theme in ('midnight','rose','ocean','cream')),
  button_style text not null default 'rounded' check (button_style in ('rounded','pill','outline')),
  links jsonb not null default '[]'::jsonb,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.link_pages enable row level security;
grant select on public.link_pages to anon, authenticated;
grant insert, update, delete on public.link_pages to authenticated;
drop policy if exists "public reads published link pages" on public.link_pages;
create policy "public reads published link pages" on public.link_pages
for select to anon, authenticated using (is_published = true);
drop policy if exists "owners manage own link page" on public.link_pages;
create policy "owners manage own link page" on public.link_pages
for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create index if not exists link_pages_slug_idx on public.link_pages(slug);
