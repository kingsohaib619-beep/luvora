-- Run this migration once in the Supabase SQL Editor.
-- Stores the exact selected template identifier with each gift.
alter table public.gifts add column if not exists template_key text;
