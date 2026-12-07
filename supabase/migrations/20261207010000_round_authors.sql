-- Players who wrote a round can't play the quiz made from it (they already
-- know the answers).

alter table mindright.quizzes
  add column author_id uuid references mindright.profiles (id) on delete set null;
create index quizzes_author_id_idx on mindright.quizzes (author_id);

-- Backfill quizzes already made from submitted rounds.
update mindright.quizzes q
   set author_id = s.user_id
  from mindright.round_submissions s
 where s.quiz_id = q.id and q.author_id is null;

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

  insert into mindright.quizzes (title, description, author_id)
  values (btrim(s.title), 'Round submitted by ' || coalesce(author, 'a player') || '.', s.user_id)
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

create or replace function mindright.start_attempt(p_quiz_id uuid)
returns mindright.attempts
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q mindright.quizzes;
  result mindright.attempts;
begin
  if uid is null then
    raise exception 'Sign in to play.' using errcode = '28000';
  end if;

  if not exists (select 1 from mindright.profiles where id = uid) then
    raise exception 'Choose a display name before playing.' using errcode = 'P0001';
  end if;

  select * into result from mindright.attempts where quiz_id = p_quiz_id and user_id = uid;
  if found then
    return result;
  end if;

  select * into q from mindright.quizzes where id = p_quiz_id;
  if not found or not mindright_private.quiz_is_open(q) then
    raise exception 'This quiz is not open.' using errcode = 'P0001';
  end if;

  if q.author_id = uid then
    raise exception 'You wrote this round, so you can''t play it.' using errcode = 'P0001';
  end if;

  insert into mindright.attempts (quiz_id, user_id)
  values (p_quiz_id, uid)
  on conflict (quiz_id, user_id) do nothing
  returning * into result;

  if result.id is null then
    select * into result from mindright.attempts where quiz_id = p_quiz_id and user_id = uid;
  end if;

  return result;
end;
$$;
