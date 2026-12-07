-- Daily drops and a weekly leaderboard.
--
--   * Quizzes now drop every day at midnight Eastern, still one per day and
--     still exactly 5 questions (both enforced by the earlier migration).
--   * weekly_leaderboard ranks players on the quizzes that dropped in a given
--     Monday-to-Sunday week (Eastern), counting only attempts submitted before
--     that week ended. Playing old quizzes from the archive later still counts
--     toward the all-time boards, but not toward a finished week.

-- ---------------------------------------------------------------------------
-- Every day is a drop day
-- ---------------------------------------------------------------------------

alter table mindright.quizzes drop constraint quizzes_drop_date_mwf;

-- ---------------------------------------------------------------------------
-- Weekly leaderboard
-- ---------------------------------------------------------------------------

create view mindright.weekly_leaderboard
with (security_invoker = true) as
with weekly as (
  select
    date_trunc('week', q.drop_date)::date as week_start,
    a.user_id,
    a.score,
    a.submitted_at - a.started_at as duration
  from mindright.attempts a
  join mindright.quizzes q on q.id = a.quiz_id
  where a.submitted_at is not null
    and q.drop_date is not null
    and a.submitted_at
        < ((date_trunc('week', q.drop_date)::date + 7)::timestamp at time zone 'America/New_York')
)
select
  w.week_start,
  w.user_id,
  p.display_name,
  sum(w.score)::integer as total_score,
  count(*)::integer as quizzes_played,
  (extract(epoch from sum(w.duration)) * 1000)::bigint as total_duration_ms,
  rank() over (
    partition by w.week_start
    order by sum(w.score) desc, sum(w.duration) asc
  ) as rank
from weekly w
join mindright.profiles p on p.id = w.user_id
group by w.week_start, w.user_id, p.display_name;

grant select on mindright.weekly_leaderboard to anon, authenticated;
