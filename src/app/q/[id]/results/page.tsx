import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { formatDuration, imageUrl, ordinal, type Quiz } from "@/lib/quiz";
import { ClearDraft } from "./clear-draft";

export const metadata: Metadata = { title: "Your results" };

export default async function ResultsPage({ params }: PageProps<"/q/[id]/results">) {
  const { id } = await params;
  const { supabase, user } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/q/${id}/results`)}`);

  const { data: quiz } = await supabase.from("quizzes").select("*").eq("id", id).maybeSingle();
  if (!quiz) notFound();
  const q = quiz as Quiz;

  const { data: attempt } = await supabase
    .from("attempts")
    .select("id, score, started_at, submitted_at")
    .eq("quiz_id", id)
    .eq("user_id", user.id)
    .maybeSingle();
  if (!attempt?.submitted_at) redirect(`/q/${id}`);

  const [{ data: questions }, { data: responses }, { data: keys }, { data: mine }, { count }] =
    await Promise.all([
      supabase.from("questions").select("id, position, prompt, image_path").eq("quiz_id", id).order("position"),
      supabase.from("attempt_answers").select("question_id, response, is_correct").eq("attempt_id", attempt.id),
      supabase.from("question_answers").select("question_id, answers, questions!inner(quiz_id)").eq("questions.quiz_id", id),
      supabase.from("quiz_leaderboard").select("rank").eq("quiz_id", id).eq("user_id", user.id).maybeSingle(),
      supabase.from("attempts").select("id", { count: "exact", head: true }).eq("quiz_id", id).not("submitted_at", "is", null),
    ]);

  const byQuestion = new Map((responses ?? []).map((r) => [r.question_id, r]));
  const keyByQuestion = new Map((keys ?? []).map((k) => [k.question_id, k.answers as string[]]));
  const durationMs = new Date(attempt.submitted_at).getTime() - new Date(attempt.started_at).getTime();
  const total = questions?.length ?? q.question_count;

  return (
    <div className="stack-lg">
      <ClearDraft attemptId={attempt.id} />
      <div className="sheet">
        <div className="sheet-head" style={{ display: "flex", justifyContent: "space-between", gap: "1rem", alignItems: "flex-start", flexWrap: "wrap" }}>
          <div className="stack" style={{ maxWidth: "26rem" }}>
            <h1>{q.title}</h1>
            <p className="muted">
              {mine?.rank ? (
                <>
                  You&apos;re <strong style={{ color: "var(--ink)" }}>{ordinal(mine.rank)}</strong> of{" "}
                  {count ?? "?"} so far. Finished in {formatDuration(durationMs)}.
                </>
              ) : (
                <>Finished in {formatDuration(durationMs)}.</>
              )}
            </p>
          </div>
          <p className="score-mark num" aria-label={`Score: ${attempt.score} out of ${total}`}>
            {attempt.score}/{total}
          </p>
        </div>

        <ol className="q-list">
          {(questions ?? []).map((question, i) => {
            const r = byQuestion.get(question.id);
            const accepted = keyByQuestion.get(question.id) ?? [];
            const img = imageUrl(question.image_path);
            const response = r?.response?.trim() ?? "";
            return (
              <li key={question.id} className="q-item">
                <span className="q-num" aria-hidden="true">
                  {i + 1}
                </span>
                {r && (
                  <span className="mark" aria-hidden="true">
                    {r.is_correct ? "✓" : "✗"}
                  </span>
                )}
                <p className="q-prompt">{question.prompt}</p>
                {img && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img} alt="" className="q-image" loading="lazy" />
                )}
                <div>
                  <span className="visually-hidden">
                    {r?.is_correct ? "Correct. " : "Incorrect. "}Your answer:
                  </span>
                  {response ? (
                    <span className={`answer-given ${r?.is_correct ? "right" : "wrong"}`}>{response}</span>
                  ) : (
                    <span className="answer-given blank">left blank</span>
                  )}
                  {!r?.is_correct && accepted.length > 0 && (
                    <span className="correction">
                      <span className="visually-hidden">Correct answer: </span>
                      {accepted[0]}
                    </span>
                  )}
                </div>
                {accepted.length > 1 && (
                  <p className="muted small">Also accepted: {accepted.slice(1).join(", ")}</p>
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="row-actions">
        <Link href={`/q/${id}`} className="button">
          See the leaderboard
        </Link>
        <Link href="/" className="button secondary">
          More quizzes
        </Link>
      </div>
    </div>
  );
}
