-- Fixed-size quizzes on a fixed schedule, an average-score leaderboard, and
-- player suggestions (category requests and whole rounds).
--
--   * Every quiz has exactly 5 questions. A 6th can't be added, and a quiz
--     can't be published until it has 5.
--   * Quizzes drop on Monday, Wednesday, and Friday at midnight Eastern, one
--     per day. drop_date sets opens_at; quizzes no longer close, so the
--     archive stays playable.
--   * Players can request categories and submit 5-question rounds. Admins
--     review them, and create_quiz_from_round() turns a round into a draft quiz.

-- ---------------------------------------------------------------------------
-- 5 questions per quiz
-- ---------------------------------------------------------------------------

create or replace function mindright_private.enforce_question_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Lock the quiz row so two concurrent inserts can't both see 4.
  perform 1 from mindright.quizzes where id = new.quiz_id for update;
  if (select count(*) from mindright.questions
       where quiz_id = new.quiz_id and id <> new.id) >= 5 then
    raise exception 'A quiz has exactly 5 questions.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function mindright_private.enforce_question_limit() from public;

create trigger questions_limit
before insert or update of quiz_id on mindright.questions
for each row execute function mindright_private.enforce_question_limit();

-- ---------------------------------------------------------------------------
-- Monday / Wednesday / Friday drops
-- ---------------------------------------------------------------------------

alter table mindright.quizzes add column drop_date date;
alter table mindright.quizzes
  add constraint quizzes_drop_date_mwf
  check (drop_date is null or extract(isodow from drop_date) in (1, 3, 5));
create unique index quizzes_drop_date_key on mindright.quizzes (drop_date);

-- opens_at always follows drop_date: midnight America/New_York on that day.
create or replace function mindright_private.set_quiz_opens_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.opens_at := case
    when new.drop_date is null then null
    else new.drop_date::timestamp at time zone 'America/New_York'
  end;
  return new;
end;
$$;
revoke all on function mindright_private.set_quiz_opens_at() from public;

create trigger quizzes_set_opens_at
before insert or update on mindright.quizzes
for each row execute function mindright_private.set_quiz_opens_at();

-- Backfill: published quizzes get the latest Mon/Wed/Fri on or before the day
-- they opened, and nothing closes any more.
update mindright.quizzes q
   set drop_date = d.day - case extract(isodow from d.day)::int
                             when 2 then 1 when 4 then 1 when 6 then 1 when 7 then 2 else 0
                           end
  from (
    select id, (coalesce(opens_at, created_at) at time zone 'America/New_York')::date as day
    from mindright.quizzes
  ) d
 where d.id = q.id and q.published and q.drop_date is null;

update mindright.quizzes set closes_at = null where closes_at is not null;

alter table mindright.quizzes
  add constraint quizzes_publish_ready
  check (not published or (drop_date is not null and question_count = 5));

-- ---------------------------------------------------------------------------
-- Average leaderboard
-- ---------------------------------------------------------------------------

create view mindright.average_leaderboard
with (security_invoker = true) as
select
  a.user_id,
  p.display_name,
  round(avg(a.score), 2)::double precision as avg_score,
  count(*)::integer as quizzes_played,
  (extract(epoch from avg(a.submitted_at - a.started_at)) * 1000)::bigint as avg_duration_ms,
  rank() over (
    order by avg(a.score) desc, count(*) desc, avg(a.submitted_at - a.started_at) asc
  ) as rank
from mindright.attempts a
join mindright.profiles p on p.id = a.user_id
where a.submitted_at is not null
group by a.user_id, p.display_name;

grant select on mindright.average_leaderboard to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Suggestions
-- ---------------------------------------------------------------------------

-- A round is a JSON array of exactly 5 {"prompt": text, "answers": [text, ...]}.
create or replace function mindright_private.round_is_valid(q jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when jsonb_typeof(q) <> 'array' then false
    when jsonb_array_length(q) <> 5 then false
    else not exists (
      select 1
      from jsonb_array_elements(q) e
      where case
        when jsonb_typeof(e) <> 'object'
          or jsonb_typeof(e -> 'prompt') is distinct from 'string'
          or jsonb_typeof(e -> 'answers') is distinct from 'array' then true
        when char_length(btrim(e ->> 'prompt')) not between 1 and 1000 then true
        when jsonb_array_length(e -> 'answers') not between 1 and 20 then true
        else exists (
          select 1 from jsonb_array_elements(e -> 'answers') a
          where jsonb_typeof(a) <> 'string'
             or char_length(btrim(a #>> '{}')) not between 1 and 200
        )
      end
    )
  end;
$$;

create table mindright.category_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references mindright.profiles (id) on delete cascade,
  category text not null check (char_length(btrim(category)) between 2 and 80),
  note text not null default '' check (char_length(note) <= 500),
  status text not null default 'pending' check (status in ('pending', 'used', 'dismissed')),
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index category_requests_user_id_idx on mindright.category_requests (user_id);
create index category_requests_status_idx on mindright.category_requests (status, created_at);

create table mindright.round_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references mindright.profiles (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  note text not null default '' check (char_length(note) <= 500),
  questions jsonb not null check (mindright_private.round_is_valid(questions)),
  status text not null default 'pending' check (status in ('pending', 'used', 'dismissed')),
  quiz_id uuid references mindright.quizzes (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index round_submissions_user_id_idx on mindright.round_submissions (user_id);
create index round_submissions_status_idx on mindright.round_submissions (status, created_at);
create index round_submissions_quiz_id_idx on mindright.round_submissions (quiz_id);

-- Cap how many unreviewed suggestions one player can have (TG_ARGV[0]).
create or replace function mindright_private.limit_pending_suggestions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  lim integer := tg_argv[0]::integer;
  n integer;
begin
  execute format(
    'select count(*) from %I.%I where user_id = $1 and status = ''pending''',
    tg_table_schema, tg_table_name
  ) into n using new.user_id;
  if n >= lim then
    raise exception 'You already have % waiting for review. Try again once some have been looked at.', lim
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function mindright_private.limit_pending_suggestions() from public;

create trigger category_requests_limit
before insert on mindright.category_requests
for each row execute function mindright_private.limit_pending_suggestions('10');

create trigger round_submissions_limit
before insert on mindright.round_submissions
for each row execute function mindright_private.limit_pending_suggestions('5');

alter table mindright.category_requests enable row level security;
alter table mindright.round_submissions enable row level security;

create policy "category_requests: read own or admin" on mindright.category_requests
  for select to authenticated
  using (user_id = (select auth.uid()) or (select mindright_private.is_admin()));
create policy "category_requests: insert own" on mindright.category_requests
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "category_requests: admin update" on mindright.category_requests
  for update to authenticated
  using ((select mindright_private.is_admin()))
  with check ((select mindright_private.is_admin()));
create policy "category_requests: withdraw own pending or admin" on mindright.category_requests
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'pending')
    or (select mindright_private.is_admin())
  );

create policy "round_submissions: read own or admin" on mindright.round_submissions
  for select to authenticated
  using (user_id = (select auth.uid()) or (select mindright_private.is_admin()));
create policy "round_submissions: insert own" on mindright.round_submissions
  for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "round_submissions: admin update" on mindright.round_submissions
  for update to authenticated
  using ((select mindright_private.is_admin()))
  with check ((select mindright_private.is_admin()));
create policy "round_submissions: withdraw own pending or admin" on mindright.round_submissions
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and status = 'pending')
    or (select mindright_private.is_admin())
  );

-- Column grants: players can't set status, quiz_id, or reviewed_at themselves.
grant select, delete on mindright.category_requests to authenticated;
grant insert (user_id, category, note) on mindright.category_requests to authenticated;
grant update (status, reviewed_at) on mindright.category_requests to authenticated;

grant select, delete on mindright.round_submissions to authenticated;
grant insert (user_id, title, note, questions) on mindright.round_submissions to authenticated;
grant update (status, quiz_id, reviewed_at) on mindright.round_submissions to authenticated;

-- Turn a submitted round into a draft quiz in one transaction. Runs as the
-- caller, so the admin RLS policies above still apply.
create or replace function mindright.create_quiz_from_round(p_submission_id uuid)
returns uuid
language plpgsql
volatile
security invoker
set search_path = ''
as $$
declare
  s mindright.round_submissions;
  author text;
  new_quiz uuid;
  new_question uuid;
  item record;
begin
  if not mindright_private.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;

  select * into s from mindright.round_submissions where id = p_submission_id for update;
  if not found then
    raise exception 'That submission no longer exists.' using errcode = 'P0001';
  end if;
  if s.quiz_id is not null then
    return s.quiz_id;
  end if;

  select display_name into author from mindright.profiles where id = s.user_id;

  insert into mindright.quizzes (title, description)
  values (btrim(s.title), 'Round submitted by ' || coalesce(author, 'a player') || '.')
  returning id into new_quiz;

  for item in
    select e.value, e.ordinality
    from jsonb_array_elements(s.questions) with ordinality as e(value, ordinality)
    order by e.ordinality
  loop
    insert into mindright.questions (quiz_id, position, prompt)
    values (new_quiz, item.ordinality, btrim(item.value ->> 'prompt'))
    returning id into new_question;

    insert into mindright.question_answers (question_id, answers)
    values (
      new_question,
      array(select btrim(a) from jsonb_array_elements_text(item.value -> 'answers') as a)
    );
  end loop;

  update mindright.round_submissions
     set status = 'used', quiz_id = new_quiz, reviewed_at = now()
   where id = s.id;

  return new_quiz;
end;
$$;
revoke all on function mindright.create_quiz_from_round(uuid) from public, anon;
grant execute on function mindright.create_quiz_from_round(uuid) to authenticated;
