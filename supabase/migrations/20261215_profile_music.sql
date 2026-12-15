-- Add a song to each Luvora profile. Public profile pages read this URL and title.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_music_url text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS profile_music_title text;

-- Permit common profile audio formats in the existing public media bucket.
UPDATE storage.buckets
SET allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/wav']
WHERE id = 'gift-media';
