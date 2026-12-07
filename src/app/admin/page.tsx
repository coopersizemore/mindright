import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { QUIZ_SIZE, quizStatus, type Quiz } from "@/lib/quiz";
import { dropDaysFrom, formatDropDay, nextDropDay } from "@/lib/schedule";
import { SubmitButton } from "@/components/submit-button";
import { createQuiz } from "./actions";

export const metadata: Metadata = { title: "Admin" };

const STATUS_LABEL = { draft: "Draft", upcoming: "Scheduled", open: "Live", closed: "Closed" };

export default async function AdminPage({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();
  const [{ data }, { count: pendingRounds }, { count: pendingCategories }] = await Promise.all([
    supabase
      .from("quizzes")
      .select("*")
      .order("drop_date", { ascending: false, nullsFirst: true })
      .order("created_at", { ascending: false }),
    supabase.from("round_submissions").select("id", { count: "exact", head: true }).eq("status", "pending"),
    supabase.from("category_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  const quizzes = (data ?? []) as Quiz[];
  const next = nextDropDay();
  const nextIsCovered = quizzes.some((q) => q.published && q.drop_date === next);
  // Days in the coming week with no published quiz: with a daily drop, gaps show up fast.
  const publishedDays = new Set(quizzes.filter((q) => q.published).map((q) => q.drop_date));
  const gaps = dropDaysFrom(next, 7).filter((d) => !publishedDays.has(d));
  const pending = (pendingRounds ?? 0) + (pendingCategories ?? 0);

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>Your quizzes</h1>
        <p>
          Each quiz has {QUIZ_SIZE} questions. One drops every day at midnight Eastern.
        </p>
      </div>

      <div className="stack">
        <p className={nextIsCovered ? "muted" : "notice"}>
          Next drop: <strong>{formatDropDay(next)}</strong>.{" "}
          {nextIsCovered ? "A quiz is scheduled." : "Nothing is scheduled for it yet."}
        </p>
        <p className={gaps.length > 0 ? "notice" : "muted"}>
          {gaps.length === 0
            ? "The next 7 days are all covered."
            : `Not covered in the next 7 days: ${gaps.map((d) => formatDropDay(d, true)).join(", ")}.`}
        </p>
        <p>
          <Link href="/admin/suggestions">Player suggestions</Link>
          {pending > 0 && (
            <span className="muted">
              {" "}
              ({pendingRounds ?? 0} {pendingRounds === 1 ? "round" : "rounds"}, {pendingCategories ?? 0}{" "}
              {pendingCategories === 1 ? "category" : "categories"} waiting)
            </span>
          )}
        </p>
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
                    {q.question_count}/{QUIZ_SIZE} questions
                    {q.drop_date && (
                      <>
                        <br />
                        {status === "upcoming" ? "Drops" : status === "draft" ? "Set for" : "Dropped"}{" "}
                        {formatDropDay(q.drop_date, true)}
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
