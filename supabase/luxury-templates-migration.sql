-- Luvora luxury templates: run once in Supabase SQL Editor
alter table public.gifts add column if not exists template_key text not null default 'luxury-love';
create index if not exists gifts_template_key_idx on public.gifts(template_key);
