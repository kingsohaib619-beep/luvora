# Luvora

Luvora is a mobile-first social platform with digital gifts, user profiles, posts/reels, direct messages, follows, notifications, and personal link pages.

## Project structure

- `index.html`, `profile.html`, `activity.html`, `chat.html`, `inbox.html`, `admin.html`: standalone HTML pages served from the repository root.
- `assets/js/`: browser JavaScript, including `config.js`, page logic, and shared modules.
- `assets/css/`: shared and page-specific styles.
- `assets/`: local avatars and static assets.
- `supabase/`: schema and SQL migrations.

## Supabase setup for a fresh project

1. Create a Supabase project and enable Email authentication.
2. Run `supabase/schema.sql` first to create the base gift/profile schema.
3. Run the required legacy feature SQL files in dependency order:
   - `supabase/messenger-migration.sql`
   - `supabase/messenger-enhancements.sql`
   - `supabase/messenger-video-support.sql`
   - `supabase/temporary-ban.sql`
   - `supabase/luxury-templates-migration.sql`
   - `supabase/admin-gold-badge-migration.sql`
   - `supabase/profile-music-migration.sql`
4. Run the timestamped files in `supabase/migrations/` in ascending filename order, ending with `20261219_security_and_fixes.sql`.
5. Promote your own account to admin from the Supabase SQL Editor using your exact account email:
   `update public.profiles set role='admin' where email='YOUR-EMAIL@example.com';`
6. Set `SUPABASE_URL` and the browser-safe `sb_publishable_...` key in `assets/js/config.js`. Never place a secret or service-role key in browser files.
7. Deploy the repository with Vercel using the Other preset, no build command, and the repository root as the output directory.

## Existing production project warning

The production database migration history may not match the SQL files currently in this repository. Do not rerun the base schema or legacy migrations on an existing production database without comparing the actual schema and migration history first. The security migration is committed as a file but is not automatically executed by a GitHub push. Apply `supabase/migrations/20261219_security_and_fixes.sql` only after confirming the earlier timestamped migrations have been applied; it expects the existing posts, follows, reports, link-pages, and messenger tables.

## Security and deployment notes

- Keep RLS enabled on all exposed tables.
- Test changes with both a normal authenticated account and an administrator account.
- The `gift-media` bucket is public because public gift pages display its assets; anyone with a media URL can view that object.
- Review Auth email templates, OTP length, email rate limits, CAPTCHA, and confirmation requirements in Supabase Dashboard before public launch.
- Configure backups, monitoring, moderation workflows, privacy policy, and terms before opening the platform broadly.
