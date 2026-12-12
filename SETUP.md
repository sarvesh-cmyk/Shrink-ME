# Shrink Me — setup & launch guide

The app has three parts:

| Part | Where it runs | What's in this repo |
|---|---|---|
| Website / installable app (patients, professionals, admin) | GitHub Pages (free) | `web/` |
| Database, logins, file storage | Supabase (Mumbai region) | `supabase/migrations/` |
| Payments | Supabase Edge Function + Razorpay | `supabase/functions/payments/` |

Video sessions use Jitsi, so you don't need a server.

---

## 1. Supabase (database + logins)

1. Sign up at supabase.com with your **personal** email and create a new project:
   - Name: `shrink-me`
   - Region: **South Asia (Mumbai)**, so health data stays in India
   - Save the database password somewhere safe.
2. In Claude, go to Settings → Connectors → Supabase, then disconnect and reconnect using this personal account.
   Claude can then apply the migrations and deploy the payments function for you.
   - Manual alternative: open **SQL Editor** and run `0001_core.sql`, then `0002_security_and_rpc.sql`, then `0003_storage.sql`.
3. **Authentication → URL Configuration**
   - Site URL: your live address (e.g. `https://<github-user>.github.io/shrink-me/`)
   - Redirect URLs: add the same address.
4. **Authentication → Emails**: before launch, set up custom SMTP (e.g. Resend or Brevo). Supabase's built-in email is limited to a few messages an hour.
5. **Make yourself admin**: sign up in the app as a patient, then run this in the SQL Editor:
   ```sql
   update profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
   ```
6. **Project Settings → API**: copy the **Project URL** and the **anon public key** for step 2.

## 2. GitHub (hosting)

1. Create a repository named `shrink-me` and push this folder to it.
2. **Settings → Secrets and variables → Actions → Variables**: add
   - `VITE_SUPABASE_URL` = Project URL
   - `VITE_SUPABASE_ANON_KEY` = anon public key
   - `VITE_JITSI_DOMAIN` (optional, see step 4)
3. **Settings → Pages → Source: GitHub Actions**.
4. Every push to `main` builds and publishes the site. The first deploy takes about 2 minutes.
5. Optional: point a custom domain (e.g. `app.shrinkme.in`) at it under Settings → Pages.

People can install it from the browser: Android Chrome → "Install app"; iPhone Safari → Share → "Add to Home Screen".

## 3. Payments (Razorpay)

The app starts in **demo mode**: bookings and donations work end to end, but no money moves.

1. Create a Razorpay account. Under **Test mode → API Keys**, generate a key pair.
2. Set them as Edge Function secrets in Supabase (Edge Functions → Secrets):
   `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`
3. Deploy the function: `supabase functions deploy payments`, or ask Claude to do it.
4. In the app: **Admin → Settings → Payments → Razorpay**.
5. Test with Razorpay's test cards or UPI `success@razorpay`. Then swap in live keys once KYC is approved.

Commission (default 20%) and the donation fee (7.5%) can be changed under Admin → Settings.
Payouts to professionals: start by settling manually each month from the Earnings numbers.
Razorpay Route can automate the split later.

## 4. Video sessions (Jitsi)

Each confirmed booking gets its own hard-to-guess room. The free `meet.jit.si` server works for
testing, but it now asks one person to sign in (Google/GitHub) before a room opens. For launch, use
**8x8 JaaS** (it has a free tier) or a self-hosted Jitsi, and set `VITE_JITSI_DOMAIN`.

## 5. Running locally

```bash
cd web
cp .env.example .env.local   # fill in your Supabase URL + anon key
npm install
npm run dev
```

Database tests (need a local Postgres):
`psql -f supabase/tests/supabase_stub.sql -f supabase/migrations/0001_core.sql -f supabase/migrations/0002_security_and_rpc.sql -f supabase/tests/scenario.sql`

---

## Before you open to the public

These aren't code. They're what makes a mental-health product safe and legal in India.

- [ ] **Privacy notice & DPDP Act 2023**: get the draft at `/privacy` reviewed by a lawyer. Name a grievance officer.
- [ ] **Crisis response**: decide who answers call-back requests, within what time, and on which days.
      Check the open flags under Admin → Crisis flags daily at minimum.
- [ ] **Crisis numbers**: re-check every number in `web/src/lib/crisis.js` against each organisation's own website.
- [ ] **Professionals**: check each RCI / medical council number against the official register before approving.
      Psychiatrists who prescribe online must follow the Telemedicine Practice Guidelines.
- [ ] **Clinical review**: have a psychologist read the companion's wording (`web/src/lib/companion.js`).
- [ ] **Terms of service and a refund policy**. Razorpay will ask for these.
- [ ] Turn on **Leaked password protection** and set a **minimum password length** in Supabase Auth.
- [ ] Run Supabase's **Security Advisor** and fix anything it flags.
