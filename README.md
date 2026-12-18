# Luvora

Luvora is a mobile-first social platform with profiles, posts and reels, direct messaging, follows, notifications, digital gifts, and personal link pages.

## Repository layout

- Root HTML pages are the static entry points served directly by Vercel.
- `assets/css/` contains shared styles and page-specific styles.
- `assets/js/` contains browser-side page logic and shared modules.
- `assets/` contains local icons, avatars, and static assets.
- `supabase/` contains the database schema, legacy SQL setup scripts, and ordered migrations.

The root HTML files intentionally remain at the repository root because the app uses direct static URLs such as `profile.html`, `chat.html`, and `activity.html`. Moving them without rewriting links, redirects, and relative asset paths would break navigation.

## Fresh Supabase setup

1. Create a Supabase project and enable Email authentication.
2. Run `supabase/schema.sql` first.
3. Run the legacy feature SQL files in dependency order:
   - `supabase/messenger-migration.sql`
   - `supabase/messenger-enhancements.sql`
   - `supabase/messenger-video-support.sql`
   - `supabase/temporary-ban.sql`
   - `supabase/luxury-templates-migration.sql`
   - `supabase/admin-gold-badge-migration.sql`
   - `supabase/profile-music-migration.sql`
4. Run timestamped migrations in `supabase/migrations/` in ascending filename order.
5. Configure the browser-safe Supabase URL and publishable key in `assets/js/config.js`. Never put a service-role or secret key in client-side code.
6. Deploy with Vercel using the Other preset, no build command, and the repository root as the output directory.

## Existing production database

A GitHub push does **not** execute SQL against Supabase. The migration `supabase/migrations/20261219_security_and_fixes.sql` was reviewed, dry-run in a rolled-back transaction, and applied successfully to the connected production project on 2026-12-18. Its recorded database migration name is `security_and_fixes_20261219`.

Do not rerun the base schema or legacy migrations on an existing production database. The security migration expects the existing profiles, posts, follows, reports, links, gifts, notifications, and messenger tables. For future production changes, take a database backup first and apply only migrations that have been checked against the live schema.

The migration includes profile-row access restrictions, protected account fields, safe public gift output, link-page public projection, message and content limits, block-aware messaging/follows, notification and conversation RPC fixes, database-side action throttling, storage MIME alignment, and missing foreign-key indexes.

## Production security checklist

- Keep RLS enabled on every table in exposed schemas.
- Test as an anonymous visitor, a normal account, a private-profile follower, a non-follower, a blocked account, and an administrator.
- Enable Supabase Auth leaked-password protection, email confirmation, CAPTCHA, and suitable email/OTP rate limits in the Supabase Dashboard.
- Review Auth redirect URLs and password-recovery URLs before launch.
- The `gift-media` bucket is public for gift-page media. Anyone with a media URL can view those objects; do not upload private chat attachments there.
- The `luvora-chat-media` bucket must remain private and its Storage policies must restrict objects to chat participants/owners.
- Keep backups, monitoring, moderation workflows, a privacy policy, and terms of service configured before opening the platform broadly.

## Manual regression checklist

- Sign up, confirm email, sign in, sign out, and complete password recovery.
- Open a public profile, a private profile, and a profile after blocking/unblocking.
- Create, edit, delete, report, like, react to, comment on, reply to, share, and repost content.
- Open a copied post link in a fresh browser tab and confirm it opens that exact post.
- Send text, image, video, and audio messages; verify private attachment access and pagination of older messages.
- Confirm notification preferences, unread counts, and follow-request actions.
- Create and open a public gift and a published personal link page.
- Confirm non-admin accounts cannot view admin data or change role, verification, or ban fields.
- Check the mobile layout, RTL alignment, keyboard navigation, and browser console for errors.
