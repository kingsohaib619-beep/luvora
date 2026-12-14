-- Luvora usernames: unique public handles for registered profiles.
alter table public.profiles add column if not exists username text;

-- Assign a stable username to existing profiles that do not have one.
update public.profiles
set username = 'luv_' || substr(replace(id::text, '-', ''), 1, 12)
where username is null or btrim(username) = '';

alter table public.profiles
  alter column username set not null;

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

alter table public.profiles
  drop constraint if exists profiles_username_format;
alter table public.profiles
  add constraint profiles_username_format
  check (username ~ '^[a-zA-Z0-9_]{3,20}$');

-- A profile can be searched/viewed by authenticated Luvora members.
alter table public.profiles enable row level security;
drop policy if exists "authenticated users can view profiles" on public.profiles;
create policy "authenticated users can view profiles"
  on public.profiles for select to authenticated
  using (true);

-- Generate a username for newly inserted profile rows if none was supplied.
create or replace function public.set_default_profile_username()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.username is null or btrim(new.username) = '' then
    select nullif(raw_user_meta_data->>'username','') into new.username from auth.users where id = new.id;
    if new.username is null then new.username := 'luv_' || substr(replace(new.id::text, '-', ''), 1, 12); end if;
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_default_username on public.profiles;
create trigger profiles_default_username
before insert on public.profiles
for each row execute function public.set_default_profile_username();
