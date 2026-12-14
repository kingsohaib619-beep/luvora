-- Add customizable profile cover image URL.
alter table public.profiles
  add column if not exists cover_url text;
