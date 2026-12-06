# payshare

A Splitwise-style app for splitting costs with friends. People sign in with Google or an emailed link, make groups, add expenses (split equally, by exact amounts, by percentages, by shares, or item by item from a receipt), attach receipt photos, comment, and record payments when someone settles up.

Built with Next.js (hosted on Vercel) and Supabase (database, sign-in and photo storage). Both are free at this size.

Setup takes about 20 minutes. You'll create three free accounts: GitHub, Supabase and Vercel. Google Cloud is optional (step 3).

---

## 1. Put the code on GitHub

1. Make a new **private** repository on github.com, for example `payshare`.
2. Unzip this folder, open a terminal in it, and run:
   ```bash
   git init && git add . && git commit -m "payshare"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/payshare.git
   git push -u origin main
   ```
   (GitHub Desktop works too: *Add existing repository*, then *Publish*.)

## 2. Create the Supabase project

1. Go to supabase.com, open **New project**, and pick the region closest to you (e.g. *East US* or *Canada Central*). Save the database password somewhere.
2. When it's ready, open **SQL Editor → New query**, paste in all of `supabase/schema.sql`, and click **Run**. It should say *Success*.
3. Open **Project Settings → API** and copy:
   - **Project URL** (`https://xxxx.supabase.co`)
   - **anon public** key

   You'll need both in step 4.

## 3. Turn on Google sign-in (optional but recommended)

The email link works with no extra setup. Google sign-in needs a key from Google:

1. Go to console.cloud.google.com, create a project called `payshare`, then open **APIs & Services → OAuth consent screen**. Choose **External**, fill in the app name and your email, and save. Then click **Publish app** so anyone can sign in (otherwise you have to add every friend as a test user).
2. Open **Credentials → Create credentials → OAuth client ID → Web application**.
   - Under **Authorized redirect URIs**, add `https://xxxx.supabase.co/auth/v1/callback` (your Supabase URL followed by `/auth/v1/callback`).
3. Copy the **Client ID** and **Client secret**.
4. In Supabase, open **Authentication → Sign In / Providers → Google**, switch it on, paste both values, and save.

## 4. Deploy on Vercel

1. On vercel.com, click **Add New → Project** and import the GitHub repo.
2. Before you click Deploy, add these **Environment Variables**:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL from step 2 |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon public key from step 2 |
   | `CRON_SECRET` | any long random string (keeps the database awake, see below) |

3. Click **Deploy**. When it finishes you get a URL like `payshare-abc.vercel.app`. You can add your own domain later under **Settings → Domains**.

## 5. Tell Supabase your site's address

In Supabase, open **Authentication → URL Configuration**:
- **Site URL**: `https://payshare-abc.vercel.app` (your real URL)
- **Redirect URLs**: add `https://payshare-abc.vercel.app/**` and `http://localhost:3000/**`

If you add a custom domain later, add it here as well.

Done. Open the site, sign in, create a group, tap **Invite**, and drop the link in your group chat.

---

## Good to know

- **The free database falls asleep.** Supabase pauses free projects after 7 days with no activity. `vercel.json` sets up a daily ping to `/api/keepalive` to prevent that. If the app ever shows errors after a quiet stretch, open the project in Supabase and click **Restore**.
- **Email limits.** Supabase's built-in email sender only sends a handful of sign-in links per hour. If friends get "rate limit" errors, have them use Google, or connect a free SMTP sender like Resend under **Authentication → Emails → SMTP Settings**.
- **Currencies aren't converted.** Each expense keeps its own currency, and balances are tracked separately per currency (e.g. "you owe ISK 4,600" and "you are owed $60"). That's on purpose: nobody argues about exchange rates.
- **Simplify debts** is on by default for new groups. It lets the group settle in the fewest payments. Turn it off in group settings to see who owes whom pair by pair instead.
- **Settling up only records the payment.** People pay each other however they normally do (e-Transfer, cash), then record it in the app.
- **Install it like an app.** On iPhone, open the site in Safari, tap Share, then **Add to Home Screen**.
- **Who can see what.** Database rules (row-level security) mean people only see groups they belong to and the profiles of people in those groups. Receipt photos sit in a private bucket that only group members can open.

## Running it on your computer

```bash
cp .env.example .env.local   # fill in the two Supabase values
npm install
npm run dev                  # http://localhost:3000
npm test                     # checks the split and balance math
```

## Where things are

```
supabase/schema.sql          tables, permissions, invite links, activity feed triggers
lib/money.ts                 all split and balance math, in whole cents (tested in money.test.ts)
lib/data.ts                  database reads, receipt upload
components/expense-form.tsx  the Add expense sheet
components/settle-sheet.tsx  the Settle up sheet
app/(app)/…                  Home, group, expense, Friends, Activity, Account, join-by-link pages
app/page.tsx                 sign-in page
```
