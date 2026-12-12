# Luvora — Digital Gift Website

A mobile-friendly static website starter for creating and sharing personalized digital gift pages.

## Deploy on Vercel (phone-friendly)

1. Download and unzip this project.
2. Create a new repository on GitHub named `luvора` or `luvora`.
3. Upload **all files inside this folder** to the repository root (not the enclosing folder).
4. Open https://vercel.com and sign in with GitHub.
5. Choose **Add New → Project**, import your Luvora repository, then select **Deploy**.
6. No build command or environment variables are required. Vercel will serve `index.html` as a static site.

## What works in this first version

- Responsive landing page for mobile and desktop.
- Four starter gift styles.
- Live gift preview while editing.
- Creates a shareable URL containing the gift text and optional photo URL.
- Shared gift pages render from the URL.

## Important limitations of this starter

This is a first deployable prototype, not the full production platform yet.

- Gift details are encoded into the share URL. There is no database or account system yet.
- The link can become long, especially if you add lots of text. Use a publicly accessible image URL; do not upload private images as data URLs.
- Anyone with the link can view its contents. Do not put private or sensitive information in a gift.
- There is no real password protection, permanent media storage, payments, analytics, or admin dashboard yet.
- The photo URL should point to an image that allows public viewing.

## Next development stage

Connect Supabase for user accounts, gift records, private media storage, real password protection, and a dashboard. Then add premium plans and payment processing appropriate for the launch country.
