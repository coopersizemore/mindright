import type { Metadata } from "next";
import { getSession } from "@/lib/session";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";

export const metadata: Metadata = { title: "Leaderboard" };

export default async function OverallLeaderboardPage() {
  const { supabase, user } = await getSession();
  const { data } = await supabase
    .from("overall_leaderboard")
    .select("user_id, display_name, rank, total_score, quizzes_played, total_duration_ms")
    .order("rank")
    .limit(200);

  const rows: BoardRow[] = (data ?? []).map((r) => ({
    user_id: r.user_id,
    display_name: r.display_name,
    rank: r.rank,
    score: r.total_score,
    duration_ms: r.total_duration_ms,
    detail: `${r.quizzes_played} ${r.quizzes_played === 1 ? "quiz" : "quizzes"}`,
  }));

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>All-time leaderboard</h1>
        <p>Total correct answers across every quiz. Ties go to whoever spent less time overall.</p>
      </div>
      <Leaderboard
        caption="Standings"
        rows={rows}
        currentUserId={user?.id}
        scoreLabel="Correct"
        empty="No one has finished a quiz yet. Be the first."
      />
    </div>
  );
}
