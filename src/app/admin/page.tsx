import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { quizStatus, type Quiz } from "@/lib/quiz";
import { SubmitButton } from "@/components/submit-button";
import { LocalTime } from "@/components/local-time";
import { createQuiz } from "./actions";

export const metadata: Metadata = { title: "Admin" };

const STATUS_LABEL = { draft: "Draft", upcoming: "Scheduled", open: "Open", closed: "Closed" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const { data } = await supabase.from("quizzes").select("*").order("created_at", { ascending: false });
  const quizzes = (data ?? []) as Quiz[];

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>Your quizzes</h1>
        <p>Write questions, set when each quiz opens and closes, and publish it when it&apos;s ready.</p>
      </div>

      <form action={createQuiz} className="panel stack">
        <div className="field">
          <label htmlFor="title">New quiz title</label>
          <input id="title" name="title" className="input" required maxLength={120} placeholder="e.g. Friday night, round 1" />
        </div>
        {sp.error && <p className="form-error" role="alert">{String(sp.error)}</p>}
        <SubmitButton pendingText="Creating…">Create quiz</SubmitButton>
      </form>

      {quizzes.length === 0 ? (
        <p className="muted">No quizzes yet. Create your first one above.</p>
      ) : (
        <ul className="quiz-list">
          {quizzes.map((q) => {
            const status = quizStatus(q);
            return (
              <li key={q.id}>
                <Link href={`/admin/q/${q.id}`} className="quiz-row">
                  <span className="quiz-title">{q.title}</span>
                  <span className="quiz-meta">
                    <span className={`pill ${status}`}>{STATUS_LABEL[status]}</span>{" "}
                    {q.question_count} questions
                    {status === "upcoming" && q.opens_at && (
                      <>
                        <br />
                        Opens <LocalTime iso={q.opens_at} />
                      </>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
