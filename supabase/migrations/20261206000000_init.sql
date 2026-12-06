-- Mindright schema: quizzes, questions, attempts, grading, leaderboards.
--
-- Security model
--   * Players never read correct answers until they have submitted that quiz
--     (RLS on question_answers).
--   * Players cannot write attempts or scores directly. start_attempt() and
--     submit_attempt() are the only write paths, and grading runs in Postgres.
--   * Admins are users listed in public.admins. Add yourself with:
--       insert into public.admins (user_id)
--       select id from auth.users where email = 'you@example.com';

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(btrim(display_name)) between 2 and 24),
  created_at timestamptz not null default now()
);
create unique index profiles_display_name_lower_idx
  on public.profiles (lower(btrim(display_name)));

create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null default '',
  published boolean not null default false,
  opens_at timestamptz,
  closes_at timestamptz,
  question_count integer not null default 0,
  created_at timestamptz not null default now(),
  check (opens_at is null or closes_at is null or opens_at < closes_at)
);
create index quizzes_published_opens_idx on public.quizzes (published, opens_at);

create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  position integer not null,
  prompt text not null check (char_length(btrim(prompt)) between 1 and 1000),
  image_path text,
  created_at timestamptz not null default now()
);
create index questions_quiz_id_position_idx on public.questions (quiz_id, position);

-- Kept apart from questions so RLS can hide it until a player submits.
create table public.question_answers (
  question_id uuid primary key references public.questions (id) on delete cascade,
  answers text[] not null check (cardinality(answers) >= 1)
);

create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score integer,
  unique (quiz_id, user_id)
);
create index attempts_user_id_idx on public.attempts (user_id);
create index attempts_quiz_submitted_idx on public.attempts (quiz_id) where submitted_at is not null;

create table public.attempt_answers (
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  response text not null default '',
  is_correct boolean not null,
  primary key (attempt_id, question_id)
);
create index attempt_answers_question_id_idx on public.attempt_answers (question_id);

-- ---------------------------------------------------------------------------
-- Helpers (private schema: not exposed through the Data API)
-- ---------------------------------------------------------------------------

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admins a where a.user_id = (select auth.uid())
  );
$$;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to anon, authenticated;

-- A quiz is visible once published and past its open time (closed quizzes
-- stay visible so their leaderboards can be viewed).
create or replace function private.quiz_is_visible(q public.quizzes)
returns boolean
language sql
stable
set search_path = ''
as $$
  select q.published and (q.opens_at is null or q.opens_at <= now());
$$;

create or replace function private.quiz_is_open(q public.quizzes)
returns boolean
language sql
stable
set search_path = ''
as $$
  select q.published
     and (q.opens_at is null or q.opens_at <= now())
     and (q.closes_at is null or now() < q.closes_at);
$$;
grant execute on function private.quiz_is_visible(public.quizzes) to anon, authenticated;
grant execute on function private.quiz_is_open(public.quizzes) to anon, authenticated;

-- Forgiving answer normalisation: case, punctuation,
-- "&" vs "and", leading articles, and extra whitespace are ignored.
create or replace function private.normalize_answer(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select btrim(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          replace(lower(coalesce(t, '')), '&', ' and '),
          '[[:punct:]]+', '', 'g'),
        '\s+', ' ', 'g'),
      '^\s*(the|an|a)\s+', '', 'i')
  );
$$;

-- Keep quizzes.question_count in sync so the quiz page can show a count
-- without exposing the questions themselves.
create or replace function private.sync_question_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  qid uuid := coalesce(new.quiz_id, old.quiz_id);
begin
  update public.quizzes
     set question_count = (select count(*) from public.questions where quiz_id = qid)
   where id = qid;
  if tg_op = 'UPDATE' and new.quiz_id is distinct from old.quiz_id then
    update public.quizzes
       set question_count = (select count(*) from public.questions where quiz_id = old.quiz_id)
     where id = old.quiz_id;
  end if;
  return null;
end;
$$;
revoke all on function private.sync_question_count() from public;

create trigger questions_sync_count
after insert or update or delete on public.questions
for each row execute function private.sync_question_count();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.admins enable row level security;
alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.question_answers enable row level security;
alter table public.attempts enable row level security;
alter table public.attempt_answers enable row level security;

-- admins: a user can see whether they are an admin. Writes only via SQL editor.
create policy "admins: read own row" on public.admins
  for select to authenticated
  using (user_id = (select auth.uid()));

-- profiles: display names are public; you manage your own.
create policy "profiles: public read" on public.profiles
  for select to anon, authenticated
  using (true);
create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- quizzes
create policy "quizzes: read visible" on public.quizzes
  for select to anon, authenticated
  using (private.quiz_is_visible(quizzes) or (select private.is_admin()));
create policy "quizzes: admin insert" on public.quizzes
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "quizzes: admin update" on public.quizzes
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "quizzes: admin delete" on public.quizzes
  for delete to authenticated
  using ((select private.is_admin()));

-- questions: only readable once you have started the quiz (so the clock is
-- fair), or by admins.
create policy "questions: read after starting" on public.questions
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.attempts a
      where a.quiz_id = questions.quiz_id
        and a.user_id = (select auth.uid())
    )
  );
create policy "questions: admin insert" on public.questions
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "questions: admin update" on public.questions
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "questions: admin delete" on public.questions
  for delete to authenticated
  using ((select private.is_admin()));

-- question_answers: admins, or players who already submitted that quiz.
create policy "question_answers: read after submitting" on public.question_answers
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1
      from public.questions q
      join public.attempts a on a.quiz_id = q.quiz_id
      where q.id = question_answers.question_id
        and a.user_id = (select auth.uid())
        and a.submitted_at is not null
    )
  );
create policy "question_answers: admin insert" on public.question_answers
  for insert to authenticated
  with check ((select private.is_admin()));
create policy "question_answers: admin update" on public.question_answers
  for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));
create policy "question_answers: admin delete" on public.question_answers
  for delete to authenticated
  using ((select private.is_admin()));

-- attempts: submitted attempts are public (leaderboards); your own in-progress
-- attempt is visible to you. No direct writes: use the RPCs below.
create policy "attempts: read submitted or own" on public.attempts
  for select to anon, authenticated
  using (
    submitted_at is not null
    or user_id = (select auth.uid())
    or (select private.is_admin())
  );
create policy "attempts: admin delete" on public.attempts
  for delete to authenticated
  using ((select private.is_admin()));

-- attempt_answers: your own responses, or admins.
create policy "attempt_answers: read own" on public.attempt_answers
  for select to authenticated
  using (
    (select private.is_admin())
    or exists (
      select 1 from public.attempts a
      where a.id = attempt_answers.attempt_id
        and a.user_id = (select auth.uid())
    )
  );

-- ---------------------------------------------------------------------------
-- Grants (tables are not exposed to the Data API automatically)
-- ---------------------------------------------------------------------------

grant select on public.admins to authenticated;
grant select on public.profiles to anon, authenticated;
grant insert, update (display_name) on public.profiles to authenticated;
grant select on public.quizzes to anon, authenticated;
grant insert, update, delete on public.quizzes to authenticated;
grant select, insert, update, delete on public.questions to authenticated;
grant select, insert, update, delete on public.question_answers to authenticated;
grant select on public.attempts to anon, authenticated;
grant delete on public.attempts to authenticated;
grant select on public.attempt_answers to authenticated;

-- ---------------------------------------------------------------------------
-- Leaderboards (security_invoker so RLS above applies)
-- ---------------------------------------------------------------------------

create view public.quiz_leaderboard
with (security_invoker = true) as
select
  a.quiz_id,
  a.user_id,
  p.display_name,
  a.score,
  (extract(epoch from (a.submitted_at - a.started_at)) * 1000)::bigint as duration_ms,
  a.submitted_at,
  rank() over (
    partition by a.quiz_id
    order by a.score desc, (a.submitted_at - a.started_at) asc
  ) as rank
from public.attempts a
join public.profiles p on p.id = a.user_id
where a.submitted_at is not null;

create view public.overall_leaderboard
with (security_invoker = true) as
select
  a.user_id,
  p.display_name,
  sum(a.score)::integer as total_score,
  count(*)::integer as quizzes_played,
  (extract(epoch from sum(a.submitted_at - a.started_at)) * 1000)::bigint as total_duration_ms,
  rank() over (
    order by sum(a.score) desc, sum(a.submitted_at - a.started_at) asc
  ) as rank
from public.attempts a
join public.profiles p on p.id = a.user_id
where a.submitted_at is not null
group by a.user_id, p.display_name;

grant select on public.quiz_leaderboard to anon, authenticated;
grant select on public.overall_leaderboard to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Player RPCs
--
-- These are SECURITY DEFINER because grading must read answers the player
-- cannot see, and scores must not be client-writable. Each one checks
-- auth.uid() itself, and only signed-in users may execute them.
-- ---------------------------------------------------------------------------

create or replace function public.start_attempt(p_quiz_id uuid)
returns public.attempts
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q public.quizzes;
  result public.attempts;
begin
  if uid is null then
    raise exception 'Sign in to play.' using errcode = '28000';
  end if;

  if not exists (select 1 from public.profiles where id = uid) then
    raise exception 'Choose a display name before playing.' using errcode = 'P0001';
  end if;

  select * into result from public.attempts where quiz_id = p_quiz_id and user_id = uid;
  if found then
    return result;
  end if;

  select * into q from public.quizzes where id = p_quiz_id;
  if not found or not private.quiz_is_open(q) then
    raise exception 'This quiz is not open.' using errcode = 'P0001';
  end if;

  insert into public.attempts (quiz_id, user_id)
  values (p_quiz_id, uid)
  on conflict (quiz_id, user_id) do nothing
  returning * into result;

  if result.id is null then
    select * into result from public.attempts where quiz_id = p_quiz_id and user_id = uid;
  end if;

  return result;
end;
$$;

-- p_responses: {"<question_id>": "<typed answer>", ...}
create or replace function public.submit_attempt(p_quiz_id uuid, p_responses jsonb)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q public.quizzes;
  att public.attempts;
  final_score integer;
begin
  if uid is null then
    raise exception 'Sign in to play.' using errcode = '28000';
  end if;

  select * into att
  from public.attempts
  where quiz_id = p_quiz_id and user_id = uid
  for update;

  if not found then
    raise exception 'Start the quiz before submitting.' using errcode = 'P0001';
  end if;
  if att.submitted_at is not null then
    raise exception 'You already submitted this quiz.' using errcode = 'P0001';
  end if;

  select * into q from public.quizzes where id = p_quiz_id;
  -- Two minutes of grace after closing for people mid-submit.
  if not q.published or (q.closes_at is not null and now() > q.closes_at + interval '2 minutes') then
    raise exception 'This quiz has closed.' using errcode = 'P0001';
  end if;

  insert into public.attempt_answers (attempt_id, question_id, response, is_correct)
  select
    att.id,
    qu.id,
    left(coalesce(p_responses ->> qu.id::text, ''), 500),
    coalesce(
      private.normalize_answer(p_responses ->> qu.id::text) <> ''
      and private.normalize_answer(p_responses ->> qu.id::text) in (
        select private.normalize_answer(x) from unnest(qa.answers) as x
      ),
      false
    )
  from public.questions qu
  left join public.question_answers qa on qa.question_id = qu.id
  where qu.quiz_id = p_quiz_id;

  select count(*) filter (where is_correct) into final_score
  from public.attempt_answers
  where attempt_id = att.id;

  update public.attempts
     set submitted_at = now(), score = final_score
   where id = att.id;

  return final_score;
end;
$$;

revoke all on function public.start_attempt(uuid) from public, anon;
revoke all on function public.submit_attempt(uuid, jsonb) from public, anon;
grant execute on function public.start_attempt(uuid) to authenticated;
grant execute on function public.submit_attempt(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: public bucket for question images; only admins can write.
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'question-images', 'question-images', true, 4194304,
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp']
)
on conflict (id) do nothing;

create policy "question-images: admin select" on storage.objects
  for select to authenticated
  using (bucket_id = 'question-images' and (select private.is_admin()));
create policy "question-images: admin insert" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'question-images' and (select private.is_admin()));
create policy "question-images: admin update" on storage.objects
  for update to authenticated
  using (bucket_id = 'question-images' and (select private.is_admin()))
  with check (bucket_id = 'question-images' and (select private.is_admin()));
create policy "question-images: admin delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'question-images' and (select private.is_admin()));
