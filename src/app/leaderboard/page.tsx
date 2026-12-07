import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE } from "@/lib/quiz";
import { addDays, formatWeek, todayInDropZone, weekStart } from "@/lib/schedule";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

function quizzesPlayed(n: number) {
  return `${n} ${n === 1 ? "quiz" : "quizzes"}`;
}

export default async function OverallLeaderboardPage() {
  const { supabase, user } = await getSession();
  const thisWeek = weekStart(todayInDropZone());
  const lastWeek = addDays(thisWeek, -7);
  const [{ data: weekly }, { data: totals }, { data: averages }] = await Promise.all([
    supabase
      .from("weekly_leaderboard")
      .select("week_start, user_id, display_name, rank, total_score, quizzes_played, total_duration_ms")
      .in("week_start", [thisWeek, lastWeek])
      .order("rank")
      .limit(400),
    supabase
      .from("overall_leaderboard")
      .select("user_id, display_name, rank, total_score, quizzes_played, total_duration_ms")
      .order("rank")
      .limit(200),
    supabase
      .from("average_leaderboard")
      .select("user_id, display_name, rank, avg_score, quizzes_played, avg_duration_ms")
      .order("rank")
      .limit(200),
  ]);

  const weekRows = (week: string): BoardRow[] =>
    (weekly ?? [])
      .filter((r) => r.week_start === week)
      .slice(0, 200)
      .map((r) => ({
        user_id: r.user_id,
        display_name: r.display_name,
        rank: r.rank,
        score: r.total_score,
        duration_ms: r.total_duration_ms,
        detail: quizzesPlayed(r.quizzes_played),
      }));
  const lastWeekRows = weekRows(lastWeek);

  const totalRows: BoardRow[] = (totals ?? []).map((r) => ({
    user_id: r.user_id,
    display_name: r.display_name,
    rank: r.rank,
    score: r.total_score,
    duration_ms: r.total_duration_ms,
    detail: quizzesPlayed(r.quizzes_played),
  }));

  const averageRows: BoardRow[] = (averages ?? []).map((r) => ({
    user_id: r.user_id,
    display_name: r.display_name,
    rank: r.rank,
    score: Number(r.avg_score).toFixed(2),
    duration_ms: r.avg_duration_ms,
    detail: quizzesPlayed(r.quizzes_played),
  }));

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>Leaderboard</h1>
        <p>This week&apos;s race, plus how everyone stacks up across every quiz.</p>
      </div>

      <section className="stack">
        <Leaderboard
          caption={`This week · ${formatWeek(thisWeek)}`}
          rows={weekRows(thisWeek)}
          currentUserId={user?.id}
          scoreLabel="Correct"
          empty="No one has played this week's quizzes yet. Be the first."
        />
        <p className="muted small">
          Total correct on the quizzes that drop Monday to Sunday (Eastern), played before the week
          ends. A new week starts Monday at midnight. Ties go to whoever spent less time.
        </p>
      </section>

      {lastWeekRows.length > 0 && (
        <section className="stack">
          <Leaderboard
            caption={`Last week · ${formatWeek(lastWeek)}`}
            rows={lastWeekRows}
            currentUserId={user?.id}
            scoreLabel="Correct"
            empty=""
          />
        </section>
      )}

      <section className="stack">
        <Leaderboard
          caption="All-time total correct"
          rows={totalRows}
          currentUserId={user?.id}
          scoreLabel="Correct"
          empty="No one has finished a quiz yet. Be the first."
        />
        <p className="muted small">Ties go to whoever spent less time overall.</p>
      </section>

      <section className="stack">
        <Leaderboard
          caption={`All-time average out of ${QUIZ_SIZE}`}
          rows={averageRows}
          currentUserId={user?.id}
          scoreLabel="Average"
          timeLabel="Avg time"
          outOf={QUIZ_SIZE}
          empty="No one has finished a quiz yet. Be the first."
        />
        <p className="muted small">
          Average correct answers per quiz played. Ties go to whoever has played more quizzes, then
          the faster average time.
        </p>
      </section>
    </div>
  );
}
