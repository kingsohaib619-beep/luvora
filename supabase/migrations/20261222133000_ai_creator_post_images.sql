-- Add optional topic-matched image metadata to AI review queue.
alter table public.ai_bot_queue add column if not exists media_url text;
alter table public.ai_bot_queue add column if not exists media_type text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'ai_bot_queue_media_type_check') then
    alter table public.ai_bot_queue add constraint ai_bot_queue_media_type_check check (media_type is null or media_type = 'image');
  end if;
end $$;
