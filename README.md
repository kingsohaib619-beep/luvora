# Luvora v2

Mobile-first digital gift creator. Static frontend + Supabase Auth, Postgres and Storage.

## Important setup (required before deploy)

1. Create a Supabase project.
2. In SQL Editor, run all of `supabase/schema.sql`.
3. Create an account on your deployed site (or enable signups in Supabase Auth).
4. In SQL Editor, promote your account to admin:
   `update public.profiles set role='admin' where email='YOUR-EMAIL@example.com';`
5. Edit `config.js`: set `SUPABASE_URL` and the browser-safe **publishable/anon key** from Supabase Project API settings. Never put a `service_role` or secret key in this file.
6. Upload all files and the `supabase` folder to the GitHub repository root. Vercel preset: Other; build command blank; output directory blank.

## Features in this starter

- Email/password registration and sign-in.
- Per-user gift dashboard; create, copy share URL, delete.
- Direct image/video/audio upload to Supabase Storage.
- Public gift pages at `/?gift=SLUG`.
- Visual template creation from the admin dashboard.
- Admin-only ZIP template package intake. ZIP must contain `template.json`, e.g.:
  `{ "name":"Spring Story", "category":"Memories", "description":"...", "emoji":"✿", "accent":"#d78ca8" }`
  ZIP packages are stored privately as pending submissions. They are not executed as arbitrary HTML/JS. Review and integrate safe template assets before publishing.
- Admin role is assigned manually in SQL, not from the browser.

## Limits / production hardening

This is a functional v2 foundation, not a fully audited commercial service. Gift media bucket is public so media in a shared gift can load without login; anyone who obtains an asset URL can view it. Public gift read policy currently permits public gift lookup; use opaque slugs and avoid sensitive content. Add rate limits, moderation/reporting, quotas, deletion cleanup for storage objects, private signed media if needed, backups, privacy policy and terms before public launch. ZIP uploads are quarantined and not automatically activated to avoid executing untrusted code.

## Supabase references

- JS client CDN and initialization: https://supabase.com/docs/reference/javascript/installing
- Client initialization: https://supabase.com/docs/reference/javascript/initializing
- Storage CDN / public vs signed URLs: https://supabase.com/docs/guides/storage/cdn/smart-cdn
