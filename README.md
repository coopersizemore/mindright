# Mindright

Trivia quizzes with a leaderboard. Players sign in with an email link, type answers
to each question, are marked on submit, and land on a per-quiz and an all-time
leaderboard (ties go to the faster finisher). Admins write quizzes at `/admin`.

Stack: Next.js 16 (Vercel) · Supabase (Postgres, Auth, Storage) · Cloudflare DNS.

## How it works

- **Grading happens in Postgres.** `submit_attempt()` compares each response to the
  accepted answers after normalising both (case, punctuation, extra spaces, leading
  "the/a/an", `&` = "and"). Players can't read `question_answers` until they've
  submitted, and can't write scores directly.
- **Fair timing.** Questions are hidden until a player presses Start, which records
  `started_at` server-side. Time = submitted − started.
- **One attempt per player per quiz.** An admin can reset an attempt from the quiz's
  admin page.
- **Admins** are rows in `public.admins`. There's no UI to grant admin, on purpose.

## Local development

```bash
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm install
npm run dev
```

Add `http://localhost:3000/auth/callback` to Supabase → Authentication → URL
Configuration → Redirect URLs.

## Deploying

### 1. Supabase (an existing project is fine)

Everything lives in its own `mindright` and `mindright_private` schemas plus a
`mindright-question-images` bucket, so it can share a project with other apps.

1. **SQL Editor**: paste `supabase/migrations/20261206000000_init.sql` and run it.
2. **Project Settings → Data API → Exposed schemas**: add `mindright` and save.
   Without this, every request fails with "Invalid schema: mindright".
3. **Authentication → URL Configuration → Redirect URLs**: add
   `https://mindright.coopersizemore.dev/auth/callback` and
   `http://localhost:3000/auth/callback`. Leave the Site URL alone if another app
   uses it. If the Mindright URL is missing here, sign-in falls back to the
   Site URL and lands on the other app.
4. **Google sign-in**: players sign in with Google only.
   - In Google Cloud Console → APIs & Services → Credentials, create an OAuth
     client ID (type "Web application"). Under Authorized redirect URIs add
     `https://<project-ref>.supabase.co/auth/v1/callback`.
   - In Supabase → Authentication → Sign In / Providers → Google, turn it on and
     paste the client ID and client secret.
5. **Project Settings → API Keys**: copy the project URL and the publishable key
   (`sb_publishable_…`).
6. Sign in on the deployed site once, then make yourself admin:

   ```sql
   insert into mindright.admins (user_id)
   select id from auth.users where email = 'YOUR_EMAIL';
   ```

Sharing a project means sharing sign-in: accounts and auth providers are common
to every app in the project. Mindright still requires players to pick a Mindright
display name, and Mindright admin is separate.

### 2. Vercel

Environment variables (Production and Preview):

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `sb_publishable_…` |
| `NEXT_PUBLIC_SITE_URL` | `https://mindright.coopersizemore.dev` |

Add the domain `mindright.coopersizemore.dev` under Project → Settings → Domains.

### 3. Cloudflare DNS

In the `coopersizemore.dev` zone, add:

| Type | Name | Target | Proxy |
| --- | --- | --- | --- |
| CNAME | `mindright` | the value Vercel shows for the domain (e.g. `cname.vercel-dns.com`) | **DNS only** (grey cloud) |

Keep it DNS-only so Vercel can issue the TLS certificate and its CDN isn't
double-proxied. If you do want the orange cloud, set SSL/TLS mode to **Full (strict)**.
