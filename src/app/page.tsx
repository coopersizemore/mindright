import Link from "next/link";
import { getSession } from "@/lib/session";
import { quizStatus, type Quiz } from "@/lib/quiz";
import { LocalTime } from "@/components/local-time";

export default async function Home() {
  const { supabase, user, isAdmin } = await getSession();

  const { data } = await supabase
    .from("quizzes")
    .select("*")
    .eq("published", true)
    .order("opens_at", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false });
  const quizzes = (data ?? []) as Quiz[];

  const { data: mine } = user
    ? await supabase.from("attempts").select("quiz_id, score, submitted_at").eq("user_id", user.id)
    : { data: [] };
  const myAttempts = new Map((mine ?? []).map((a) => [a.quiz_id as string, a]));

  const open = quizzes.filter((q) => quizStatus(q) === "open");
  const closed = quizzes.filter((q) => quizStatus(q) === "closed");

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>Pick a quiz.</h1>
        <p>Type your answers, get marked straight away, and see where you land on the board.</p>
      </div>

      <section className="quiz-group">
        <h2>Open now</h2>
        {open.length === 0 ? (
          <p className="muted" style={{ padding: "1rem 0" }}>
            No quizzes are open right now. Check back soon.
            {isAdmin && (
              <>
                {" "}
                <Link href="/admin">Write one</Link>.
              </>
            )}
          </p>
        ) : (
          <ul className="quiz-list">
            {open.map((q) => {
              const a = myAttempts.get(q.id);
              return (
                <li key={q.id}>
                  <Link href={`/q/${q.id}`} className="quiz-row">
                    <span className="quiz-title">{q.title}</span>
                    <span className="quiz-meta">
                      {a?.submitted_at ? (
                        <span className="open-now">
                          You scored {a.score}/{q.question_count}
                        </span>
                      ) : a ? (
                        <span className="open-now">In progress</span>
                      ) : (
                        <span>{q.question_count} questions</span>
                      )}
                      {q.closes_at && (
                        <>
                          <br />
                          Closes <LocalTime iso={q.closes_at} />
                        </>
                      )}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {closed.length > 0 && (
        <section className="quiz-group">
          <h2>Finished</h2>
          <ul className="quiz-list">
            {closed.map((q) => {
              const a = myAttempts.get(q.id);
              return (
                <li key={q.id}>
                  <Link href={`/q/${q.id}`} className="quiz-row">
                    <span className="quiz-title">{q.title}</span>
                    <span className="quiz-meta">
                      {a?.submitted_at ? `You scored ${a.score}/${q.question_count}` : "See results"}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
