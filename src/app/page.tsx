import Link from "next/link";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE, quizStatus, type Quiz } from "@/lib/quiz";
import { formatDropDay, nextDropDay, todayInDropZone, weekStart } from "@/lib/schedule";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";

type MyAttempt = { quiz_id: string; score: number | null; submitted_at: string | null };

function attemptLabel(quiz: Quiz, attempt?: MyAttempt, userId?: string) {
  if (attempt?.submitted_at) return `You got ${attempt.score}/${quiz.question_count}`;
  if (attempt) return "In progress";
  if (userId && quiz.author_id === userId) return "Your round";
  return "Play";
}

function Coaster({ quiz, attempt, userId }: { quiz: Quiz; attempt?: MyAttempt; userId?: string }) {
  const played = Boolean(attempt?.submitted_at);
  return (
    <li>
      <Link href={`/q/${quiz.id}`} className={`coaster${played ? " played" : ""}`}>
        {quiz.drop_date && (
          <span className="coaster-date">{formatDropDay(quiz.drop_date, true)}</span>
        )}
        <span className="coaster-title">{quiz.title}</span>
        <span className="coaster-status">{attemptLabel(quiz, attempt, userId)}</span>
      </Link>
    </li>
  );
}

function TodayAction({
  quiz,
  attempt,
  userId,
}: {
  quiz: Quiz;
  attempt?: MyAttempt;
  userId?: string;
}) {
  if (attempt?.submitted_at) {
    return (
      <>
        <p className="chalk-score">
          You got <strong>{attempt.score}</strong> out of {quiz.question_count}
        </p>
        <Link href={`/q/${quiz.id}/results`} className="button">
          See your answers
        </Link>
      </>
    );
  }
  if (userId && quiz.author_id === userId) {
    return (
      <p className="chalk-note">
        You wrote this one, so it&apos;s not yours to play. Cheers for the round.
      </p>
    );
  }
  return (
    <Link href={`/q/${quiz.id}`} className="button big">
      {attempt ? "Finish today's round" : "Play today's round"}
    </Link>
  );
}

export default async function Home() {
  const { supabase, user, isAdmin } = await getSession();
  const thisWeek = weekStart(todayInDropZone());

  const [{ data }, { data: mine }, { data: weekly }] = await Promise.all([
    supabase
      .from("quizzes")
      .select("*")
      .eq("published", true)
      .order("drop_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false }),
    user
      ? supabase.from("attempts").select("quiz_id, score, submitted_at").eq("user_id", user.id)
      : Promise.resolve({ data: [] }),
    supabase
      .from("weekly_leaderboard")
      .select("user_id, display_name, rank, total_score, total_duration_ms")
      .eq("week_start", thisWeek)
      .order("rank")
      .limit(5),
  ]);

  // Admins can read scheduled quizzes too; only show what has dropped.
  const quizzes = ((data ?? []) as Quiz[]).filter((q) => quizStatus(q) !== "upcoming");
  const myAttempts = new Map(((mine ?? []) as MyAttempt[]).map((a) => [a.quiz_id, a]));
  const weekRows: BoardRow[] = (weekly ?? []).map((r) => ({
    user_id: r.user_id,
    display_name: r.display_name,
    rank: r.rank,
    score: r.total_score,
    duration_ms: r.total_duration_ms,
  }));

  const [latest, ...archive] = quizzes;
  const next = nextDropDay();

  return (
    <div className="home">
      <div className="marquee">
        <h1>{QUIZ_SIZE} questions, every day.</h1>
        <p>
          A new round drops at midnight Eastern. Type your answers, get marked on the spot, and
          fight for the top of the weekly board.
        </p>
      </div>

      <div className="tonight">
        <section className="chalkboard" aria-labelledby="tonight-title">
          {latest ? (
            <>
              <p className="chalk-kicker">Today&apos;s round</p>
              <h2 id="tonight-title" className="chalk-title">
                {latest.title}
              </h2>
              {latest.description && <p className="chalk-desc">{latest.description}</p>}
              <div className="chalk-action">
                <TodayAction
                  quiz={latest}
                  attempt={myAttempts.get(latest.id)}
                  userId={user?.id}
                />
              </div>
              <p className="chalk-note">Next round drops {formatDropDay(next)} at midnight.</p>
            </>
          ) : (
            <>
              <h2 id="tonight-title" className="chalk-title">
                Doors open soon
              </h2>
              <p className="chalk-note">
                The first round drops {formatDropDay(next)} at midnight.
                {isAdmin && (
                  <>
                    {" "}
                    <Link href="/admin">Schedule one</Link>.
                  </>
                )}
              </p>
            </>
          )}
        </section>

        <div className="week-board">
          <Leaderboard
            caption="This week"
            rows={weekRows}
            currentUserId={user?.id}
            scoreLabel="Correct"
            empty="Nobody's on the board yet this week. Your name could be first."
          >
            <Link href="/leaderboard" className="board-link">
              Full leaderboard
            </Link>
          </Leaderboard>
        </div>
      </div>

      {archive.length > 0 && (
        <section className="archive" aria-labelledby="archive-title">
          <div className="archive-head">
            <h2 id="archive-title">Past rounds</h2>
            <p>Every past round is still playable, and still counts toward the leaderboard.</p>
          </div>
          <ul className="coasters">
            {archive.map((q) => (
              <Coaster key={q.id} quiz={q} attempt={myAttempts.get(q.id)} userId={user?.id} />
            ))}
          </ul>
        </section>
      )}

      <aside className="sticky-note">
        <p>Got a round in you?</p>
        <Link href="/suggest">Request a category or submit your own round</Link>
      </aside>
    </div>
  );
}
