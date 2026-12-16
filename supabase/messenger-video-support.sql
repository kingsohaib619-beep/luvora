-- Luvora Messenger: enable video uploads including iPhone .MOV / QuickTime.
-- Run this once in Supabase SQL Editor for the existing bucket.
update storage.buckets
set allowed_mime_types = null,
    file_size_limit = 209715200
where id = 'luvora-chat-media';
