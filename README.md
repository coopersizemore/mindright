# Mindright

Trivia quizzes with a leaderboard. A new 5-question quiz drops every day.
Players sign in with Google, type answers, are marked on submit, and land on a
per-quiz leaderboard, a weekly board, and all-time boards for total correct and
average out of 5. Past quizzes stay playable in the archive. Players can
request categories and submit whole rounds at `/suggest`; admins write quizzes and
review suggestions at `/admin`.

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
- **Exactly 5 questions.** The database refuses a 6th question and won't let a
  quiz be published with fewer than 5.
- **Daily schedule.** Each quiz has a `drop_date`, with one quiz per day. It
  opens at midnight America/New_York on that day (a trigger sets `opens_at`)
  and never closes. The schedule logic lives in `src/lib/schedule.ts` and the
  `20261207000000_schedule_and_suggestions.sql` and
  `20261207020000_daily_drops_weekly_board.sql` migrations; keep them in step.
  The admin page flags any of the next 7 days with no published quiz.
- **Weekly leaderboard.** `weekly_leaderboard` ranks total correct on the
  quizzes that drop in a Monday–Sunday week (Eastern), counting only attempts
  submitted before that week ends, so replaying the archive later doesn't
  change a finished week. Ties go to less total time. `/leaderboard` shows this
  week and last week above the all-time boards.
- **Suggestions.** `category_requests` and `round_submissions` are private to the
  submitter and admins. Players can have at most 10 waiting category requests and
  5 waiting rounds. `create_quiz_from_round()` turns a round into a draft quiz
  and records the submitter as `quizzes.author_id`; `start_attempt()` refuses
  to let the author play it.
- **Leagues** are private leaderboards for a group of friends (`/leagues`).
  Anyone with a display name can start one (up to 10 they own); members join
  through an invite link (`/join/<code>`) that any member can share, up to 50
  per league. Only the owner can rename, delete, or remove players. A removed
  player keeps a `removed_at` row so the link can't bring them back until the
  owner lets them back in. League standings filter the global leaderboard
  views to the members and re-rank in the app (`src/lib/leagues.ts`).
  Creating and joining go through `create_league()` and `join_league()` so
  the caps can't be skipped.
- **Admins** are rows in `mindright.admins`. There's no UI to grant admin, on purpose.

## Local development

```bash
cp .env.example .env.local   # fill in your Supabase URL and publishable key
npm install
npm run dev
```

Add `http://localhost:3000/**` to Supabase → Authentication → URL
Configuration → Redirect URLs.

## Deploying

### 1. Supabase (an existing project is fine)

Everything lives in its own `mindright` and `mindright_private` schemas plus a
`mindright-question-images` bucket, so it can share a project with other apps.

1. **SQL Editor**: run each file in `supabase/migrations/` in order.
2. **Project Settings → Data API → Exposed schemas**: add `mindright` and save.
   Without this, every request fails with "Invalid schema: mindright".
3. **Authentication → URL Configuration → Redirect URLs**: add
   `https://mindright.coopersizemore.dev/**` and
   `http://localhost:3000/**`. Leave the Site URL alone if another app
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
