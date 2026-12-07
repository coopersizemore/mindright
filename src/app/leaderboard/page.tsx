import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE } from "@/lib/quiz";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

function quizzesPlayed(n: number) {
  return `${n} ${n === 1 ? "quiz" : "quizzes"}`;
}

export default async function OverallLeaderboardPage() {
  const { supabase, user } = await getSession();
  const [{ data: totals }, { data: averages }] = await Promise.all([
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
        <h1>All-time leaderboard</h1>
        <p>How everyone stacks up across every quiz, by total and by average.</p>
      </div>

      <section className="stack">
        <Leaderboard
          caption="Total correct"
          rows={totalRows}
          currentUserId={user?.id}
          scoreLabel="Correct"
          empty="No one has finished a quiz yet. Be the first."
        />
        <p className="muted small">Ties go to whoever spent less time overall.</p>
      </section>

      <section className="stack">
        <Leaderboard
          caption={`Average out of ${QUIZ_SIZE}`}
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
