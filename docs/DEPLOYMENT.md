# Deployment

## Supabase (production)

1. Create a project at supabase.com (choose a region close to your players).
2. Link and push the schema:
   ```bash
   supabase link --project-ref <ref>
   supabase db push                       # applies supabase/migrations
   psql "$DATABASE_URL" -f supabase/seed.sql   # optional demo catalogue
   ```
3. **Auth → URL configuration**: Site URL `https://winnet.com`; redirect URLs `https://winnet.com/auth/callback`.
4. **Auth → Email**: enable confirmations; configure a custom SMTP sender for deliverability.
5. **Auth → Providers / Security**: enable leaked-password protection, CAPTCHA (hCaptcha/Turnstile) and MFA for staff.
6. Storage buckets `media`, `claims` (private) and `avatars` are created by migration 004.

> Future migrations: Supabase grants EXECUTE on new functions to `anon`/`authenticated` by default. Every new
> SQL function must end with explicit `revoke … from public, anon, authenticated` and targeted grants, as in 003.

## Vercel (recommended)

1. Import the repository. Framework: Next.js. Node 20+.
2. Environment variables (Production + Preview), from `.env.example`:
   `NEXT_PUBLIC_SITE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
   `CRON_SECRET`, `REAL_MONEY_ENABLED=false`, optional `RESEND_API_KEY`, `EMAIL_FROM`, Twilio, provider keys.
3. `vercel.json` schedules `/api/cron` once a day (the Hobby plan limit; on Pro change it to `*/15 * * * *`). Vercel sends `Authorization: Bearer $CRON_SECRET`.
4. Add the domain `winnet.com`, enforce HTTPS. Geo headers (`x-vercel-ip-country`) power country restrictions.
5. Payment webhooks (only when licensed): `https://winnet.com/api/payments/webhook/stripe`, `…/flutterwave`.

## Other hosts

Any Node 20 host works (`npm run build && npm start`). Put the site behind a CDN that sets a country header
(`cf-ipcountry` on Cloudflare is supported) and call `/api/cron` on a schedule with the bearer secret.

## Post-deploy checklist

- [ ] Create the first Super Admin (docs/ADMIN.md) and enable MFA for staff accounts
- [ ] Update Platform settings: support email, social links, SEO, allowed/blocked countries
- [ ] Have counsel replace the template Terms, Privacy and Responsible Play pages
- [ ] Confirm `/robots.txt` and `/sitemap.xml`, submit the sitemap to search engines
- [ ] Run a demo purchase → draw → publish → verify → claim cycle end to end
