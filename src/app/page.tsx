import Link from "next/link";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE, quizStatus, type Quiz } from "@/lib/quiz";
import { formatDropDay, nextDropDay } from "@/lib/schedule";

type MyAttempt = { quiz_id: string; score: number | null; submitted_at: string | null };

function QuizRow({ quiz, attempt, userId }: { quiz: Quiz; attempt?: MyAttempt; userId?: string }) {
  return (
    <li>
      <Link href={`/q/${quiz.id}`} className="quiz-row">
        <span className="quiz-title">{quiz.title}</span>
        <span className="quiz-meta">
          {attempt?.submitted_at ? (
            <span className="open-now">
              You scored {attempt.score}/{quiz.question_count}
            </span>
          ) : attempt ? (
            <span className="open-now">In progress</span>
          ) : userId && quiz.author_id === userId ? (
            <span>Your round</span>
          ) : (
            <span>Play</span>
          )}
          {quiz.drop_date && (
            <>
              <br />
              {formatDropDay(quiz.drop_date, true)}
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

export default async function Home() {
  const { supabase, user, isAdmin } = await getSession();

  const { data } = await supabase
    .from("quizzes")
    .select("*")
    .eq("published", true)
    .order("drop_date", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  // Admins can read scheduled quizzes too; only show what has dropped.
  const quizzes = ((data ?? []) as Quiz[]).filter((q) => quizStatus(q) !== "upcoming");

  const { data: mine } = user
    ? await supabase.from("attempts").select("quiz_id, score, submitted_at").eq("user_id", user.id)
    : { data: [] };
  const myAttempts = new Map(((mine ?? []) as MyAttempt[]).map((a) => [a.quiz_id, a]));

  const [latest, ...archive] = quizzes;
  const next = nextDropDay();

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>{QUIZ_SIZE} questions, every day.</h1>
        <p>
          A new quiz drops every day at midnight Eastern. Type your answers, get marked straight
          away, and see where you land on the <Link href="/leaderboard">weekly board</Link>. The
          next one drops <strong>{formatDropDay(next)}</strong>.
        </p>
      </div>

      <section className="quiz-group">
        <h2>Latest</h2>
        {latest ? (
          <ul className="quiz-list">
            <QuizRow quiz={latest} attempt={myAttempts.get(latest.id)} userId={user?.id} />
          </ul>
        ) : (
          <p className="muted" style={{ padding: "1rem 0" }}>
            The first quiz drops {formatDropDay(next)}.
            {isAdmin && (
              <>
                {" "}
                <Link href="/admin">Schedule one</Link>.
              </>
            )}
          </p>
        )}
      </section>

      {archive.length > 0 && (
        <section className="quiz-group">
          <h2>Archive</h2>
          <p className="muted small" style={{ paddingTop: "0.75rem" }}>
            Every past quiz is still playable, and counts toward the leaderboard.
          </p>
          <ul className="quiz-list">
            {archive.map((q) => (
              <QuizRow key={q.id} quiz={q} attempt={myAttempts.get(q.id)} userId={user?.id} />
            ))}
          </ul>
        </section>
      )}

      <p className="muted small">
        Got an idea for a quiz? <Link href="/suggest">Request a category or submit a round</Link>.
      </p>
    </div>
  );
}
