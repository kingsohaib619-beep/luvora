-- Allow the client to query block relationships.
-- RLS remains enabled; authenticated users can only read rows
-- where they are the blocker or the blocked user.
grant select on table public.profile_blocks to anon, authenticated;
alter table public.profile_blocks enable row level security;
