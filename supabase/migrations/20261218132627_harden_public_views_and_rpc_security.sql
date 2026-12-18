-- Harden public read models without changing the public view/RPC contracts.
-- PostgreSQL 17 supports security_invoker views.

create schema if not exists luvora_private;
revoke all on schema luvora_private from public;
grant usage on schema luvora_private to anon, authenticated;

create table if not exists luvora_private.profile_public_base (
  id uuid primary key,
  username text not null,
  display_name text not null default '',
  avatar_url text,
  gender text,
  verified boolean not null default false,
  role text not null default 'user',
  is_private boolean not null default false,
  hide_presence boolean not null default false
);
create table if not exists luvora_private.profile_private_details (
  profile_id uuid primary key references public.profiles(id) on delete cascade,
  bio text, cover_url text, profile_music_url text, profile_music_title text
);
create table if not exists luvora_private.link_pages_public (
  slug text primary key, display_name text not null, bio text not null,
  avatar_url text, theme text not null, button_style text not null,
  links jsonb not null, is_published boolean not null
);
create table if not exists luvora_private.gifts_public (
  slug text primary key, recipient text not null, sender text, title text not null,
  message text not null, accent text, effects boolean, media jsonb not null,
  music_url text, template_key text not null, template_id uuid
);

alter table luvora_private.profile_public_base enable row level security;
alter table luvora_private.profile_private_details enable row level security;
alter table luvora_private.link_pages_public enable row level security;
alter table luvora_private.gifts_public enable row level security;

drop policy if exists "public profile projection rows" on luvora_private.profile_public_base;
create policy "public profile projection rows" on luvora_private.profile_public_base
for select to anon, authenticated using (username is not null and username <> '');

drop policy if exists "visible profile detail projection rows" on luvora_private.profile_private_details;
create policy "visible profile detail projection rows" on luvora_private.profile_private_details
for select to anon, authenticated using (
  exists (
    select 1 from luvora_private.profile_public_base b
    where b.id = profile_id and (
      not coalesce(b.is_private, false)
      or b.id = (select auth.uid())
      or exists (
        select 1 from public.follows f
        where f.follower_id = (select auth.uid())
          and f.following_id = b.id and f.status = 'accepted'
      )
    )
  )
);

drop policy if exists "published link projection rows" on luvora_private.link_pages_public;
create policy "published link projection rows" on luvora_private.link_pages_public
for select to anon, authenticated using (is_published = true);

drop policy if exists "public gift projection rows" on luvora_private.gifts_public;
create policy "public gift projection rows" on luvora_private.gifts_public
for select to anon, authenticated using (true);

revoke all on all tables in schema luvora_private from public, anon, authenticated;
grant select on luvora_private.profile_public_base, luvora_private.profile_private_details,
  luvora_private.link_pages_public, luvora_private.gifts_public to anon, authenticated;

alter table public.follows enable row level security;
grant select on public.follows to anon, authenticated;

create or replace function luvora_private.sync_profile_projection()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, luvora_private as $$
begin
  if tg_op = 'DELETE' then
    delete from luvora_private.profile_private_details where profile_id = old.id;
    delete from luvora_private.profile_public_base where id = old.id;
    return old;
  end if;
  if new.username is null or new.username = '' then
    delete from luvora_private.profile_private_details where profile_id = new.id;
    delete from luvora_private.profile_public_base where id = new.id;
    return new;
  end if;
  insert into luvora_private.profile_public_base
    (id, username, display_name, avatar_url, gender, verified, role, is_private, hide_presence)
  values (new.id, new.username, new.display_name, new.avatar_url, new.gender,
    new.verified, new.role, new.is_private, coalesce(new.hide_presence, false))
  on conflict (id) do update set
    username=excluded.username, display_name=excluded.display_name,
    avatar_url=excluded.avatar_url, gender=excluded.gender, verified=excluded.verified,
    role=excluded.role, is_private=excluded.is_private, hide_presence=excluded.hide_presence;
  insert into luvora_private.profile_private_details
    (profile_id, bio, cover_url, profile_music_url, profile_music_title)
  values (new.id, new.bio, new.cover_url, new.profile_music_url, new.profile_music_title)
  on conflict (profile_id) do update set
    bio=excluded.bio, cover_url=excluded.cover_url,
    profile_music_url=excluded.profile_music_url, profile_music_title=excluded.profile_music_title;
  return new;
end;
$$;
revoke all on function luvora_private.sync_profile_projection() from public, anon, authenticated;

create or replace function luvora_private.sync_link_page_projection()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, luvora_private as $$
begin
  if tg_op = 'DELETE' then
    delete from luvora_private.link_pages_public where slug = old.slug;
    return old;
  end if;
  insert into luvora_private.link_pages_public
    (slug, display_name, bio, avatar_url, theme, button_style, links, is_published)
  values (new.slug, new.display_name, new.bio, new.avatar_url, new.theme,
    new.button_style, new.links, new.is_published)
  on conflict (slug) do update set
    display_name=excluded.display_name, bio=excluded.bio, avatar_url=excluded.avatar_url,
    theme=excluded.theme, button_style=excluded.button_style, links=excluded.links,
    is_published=excluded.is_published;
  return new;
end;
$$;
revoke all on function luvora_private.sync_link_page_projection() from public, anon, authenticated;

create or replace function luvora_private.sync_gift_projection()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, luvora_private as $$
begin
  if tg_op = 'DELETE' then
    delete from luvora_private.gifts_public where slug = old.slug;
    return old;
  end if;
  insert into luvora_private.gifts_public
    (slug, recipient, sender, title, message, accent, effects, media, music_url, template_key, template_id)
  values (new.slug, new.recipient, new.sender, new.title, new.message, new.accent,
    new.effects, new.media, new.music_url, new.template_key, new.template_id)
  on conflict (slug) do update set
    recipient=excluded.recipient, sender=excluded.sender, title=excluded.title,
    message=excluded.message, accent=excluded.accent, effects=excluded.effects,
    media=excluded.media, music_url=excluded.music_url,
    template_key=excluded.template_key, template_id=excluded.template_id;
  return new;
end;
$$;
revoke all on function luvora_private.sync_gift_projection() from public, anon, authenticated;

drop trigger if exists luvora_sync_profile_projection on public.profiles;
create trigger luvora_sync_profile_projection after insert or update or delete on public.profiles
for each row execute function luvora_private.sync_profile_projection();
drop trigger if exists luvora_sync_link_page_projection on public.link_pages;
create trigger luvora_sync_link_page_projection after insert or update or delete on public.link_pages
for each row execute function luvora_private.sync_link_page_projection();
drop trigger if exists luvora_sync_gift_projection on public.gifts;
create trigger luvora_sync_gift_projection after insert or update or delete on public.gifts
for each row execute function luvora_private.sync_gift_projection();

insert into luvora_private.profile_public_base
  (id, username, display_name, avatar_url, gender, verified, role, is_private, hide_presence)
select id, username, display_name, avatar_url, gender, verified, role, is_private, coalesce(hide_presence,false)
from public.profiles where username is not null and username <> ''
on conflict (id) do update set username=excluded.username, display_name=excluded.display_name,
  avatar_url=excluded.avatar_url, gender=excluded.gender, verified=excluded.verified,
  role=excluded.role, is_private=excluded.is_private, hide_presence=excluded.hide_presence;

insert into luvora_private.profile_private_details
  (profile_id, bio, cover_url, profile_music_url, profile_music_title)
select id, bio, cover_url, profile_music_url, profile_music_title
from public.profiles where username is not null and username <> ''
on conflict (profile_id) do update set bio=excluded.bio, cover_url=excluded.cover_url,
  profile_music_url=excluded.profile_music_url, profile_music_title=excluded.profile_music_title;

insert into luvora_private.link_pages_public
  (slug, display_name, bio, avatar_url, theme, button_style, links, is_published)
select slug, display_name, bio, avatar_url, theme, button_style, links, is_published from public.link_pages
on conflict (slug) do update set display_name=excluded.display_name, bio=excluded.bio,
  avatar_url=excluded.avatar_url, theme=excluded.theme, button_style=excluded.button_style,
  links=excluded.links, is_published=excluded.is_published;

insert into luvora_private.gifts_public
  (slug, recipient, sender, title, message, accent, effects, media, music_url, template_key, template_id)
select slug, recipient, sender, title, message, accent, effects, media, music_url, template_key, template_id
from public.gifts
on conflict (slug) do update set recipient=excluded.recipient, sender=excluded.sender,
  title=excluded.title, message=excluded.message, accent=excluded.accent, effects=excluded.effects,
  media=excluded.media, music_url=excluded.music_url, template_key=excluded.template_key,
  template_id=excluded.template_id;

create or replace view public.public_profiles
with (security_invoker=true, security_barrier=true) as
select b.username, b.display_name, d.bio, b.avatar_url, b.gender, d.cover_url,
  b.verified, d.profile_music_url, d.profile_music_title, (b.role='admin') as is_admin,
  b.is_private, b.id,
  case when b.id=(select auth.uid()) then b.hide_presence else false end as hide_presence
from luvora_private.profile_public_base b
left join luvora_private.profile_private_details d on d.profile_id=b.id;

create or replace view public.public_link_pages
with (security_invoker=true, security_barrier=true) as
select slug, display_name, bio, avatar_url, theme, button_style, links, is_published
from luvora_private.link_pages_public where is_published=true;

grant select on public.public_profiles, public.public_link_pages to anon, authenticated;

create or replace function public.get_public_gift(p_slug text)
returns jsonb language sql stable security invoker
set search_path=pg_catalog, luvora_private as $$
  select jsonb_build_object('recipient',g.recipient,'sender',g.sender,'title',g.title,
    'message',g.message,'accent',g.accent,'effects',g.effects,'media',g.media,
    'music_url',g.music_url,'template_key',g.template_key,'template_id',g.template_id)
  from luvora_private.gifts_public g where g.slug=p_slug limit 1;
$$;
revoke all on function public.get_public_gift(text) from public;
grant execute on function public.get_public_gift(text) to anon, authenticated;

create or replace function public.is_username_available(p_username text)
returns boolean language sql stable security invoker
set search_path=pg_catalog, public, auth as $$
  select case when p_username is null or p_username !~ '^[a-z0-9_]{3,20}$' then false
    else not exists (select 1 from public.public_profiles p
      where lower(p.username)=lower(p_username) and p.id is distinct from (select auth.uid()))
  end;
$$;
revoke all on function public.is_username_available(text) from public;
grant execute on function public.is_username_available(text) to anon, authenticated;

create or replace function public.can_repost_post(target_post_id uuid, viewer_id uuid)
returns boolean language sql stable security definer
set search_path=pg_catalog, public, auth set row_security=off as $$
  select (select auth.uid()) is not null and viewer_id=(select auth.uid())
    and exists (select 1 from public.posts op
      left join public.profiles p on p.id=op.author_id
      where op.id=target_post_id and (
        op.author_id=(select auth.uid()) or coalesce(p.is_private,false)=false
        or exists (select 1 from public.follows f where f.follower_id=(select auth.uid())
          and f.following_id=op.author_id and f.status='accepted')
      ));
$$;
revoke all on function public.can_repost_post(uuid,uuid) from public, anon;
grant execute on function public.can_repost_post(uuid,uuid) to authenticated;

create or replace function public.is_link_slug_available(p_slug text,p_owner_id uuid default auth.uid())
returns boolean language sql stable security definer
set search_path=pg_catalog, public, auth as $$
  select (select auth.uid()) is not null and p_owner_id=(select auth.uid())
    and case when p_slug is null or p_slug !~ '^[a-z0-9][a-z0-9-]{2,29}$' then false
      else not exists (select 1 from public.link_pages lp
        where lp.slug=p_slug and lp.owner_id is distinct from (select auth.uid())) end;
$$;
revoke all on function public.is_link_slug_available(text,uuid) from public, anon;
grant execute on function public.is_link_slug_available(text,uuid) to authenticated;

revoke all on function luvora_private.sync_profile_projection() from public, anon, authenticated;
revoke all on function luvora_private.sync_link_page_projection() from public, anon, authenticated;
revoke all on function luvora_private.sync_gift_projection() from public, anon, authenticated;
