import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { formatDuration, imageUrl, QUIZ_SIZE, quizStatus, type Quiz } from "@/lib/quiz";
import { dropDaysFrom, formatDropDay, todayInDropZone } from "@/lib/schedule";
import { SubmitButton } from "@/components/submit-button";
import { LocalTime } from "@/components/local-time";
import {
  addQuestion,
  deleteAttempt,
  deleteQuestion,
  deleteQuiz,
  moveQuestion,
  updateQuestion,
  updateQuiz,
} from "../../actions";

export const metadata: Metadata = { title: "Edit quiz" };

const STATUS_TEXT = {
  draft: "Draft. Players can't see it until you publish it.",
  upcoming: "Published and scheduled. It appears at midnight Eastern on its drop day.",
  open: "Live. Players can take it now, and it stays playable in the archive.",
  closed: "Closed. The leaderboard is still visible.",
};

export default async function EditQuizPage({ params, searchParams }: PageProps<"/admin/q/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireAdmin();

  const { data: quizData } = await supabase.from("quizzes").select("*").eq("id", id).maybeSingle();
  if (!quizData) notFound();
  const quiz = quizData as Quiz;
  const status = quizStatus(quiz);

  const [{ data: questions }, { data: keys }, { data: attempts }, { data: taken }] = await Promise.all([
    supabase.from("questions").select("id, position, prompt, image_path").eq("quiz_id", id).order("position"),
    supabase.from("question_answers").select("question_id, answers, questions!inner(quiz_id)").eq("questions.quiz_id", id),
    supabase
      .from("attempts")
      .select("id, score, started_at, submitted_at, profiles(display_name)")
      .eq("quiz_id", id)
      .order("score", { ascending: false, nullsFirst: false })
      .order("submitted_at"),
    supabase.from("quizzes").select("drop_date").not("drop_date", "is", null).neq("id", id),
  ]);
  const takenDays = new Set((taken ?? []).map((t) => t.drop_date as string));
  const dropOptions = dropDaysFrom(todayInDropZone(), 40)
    .filter((d) => !takenDays.has(d))
    .slice(0, 12);
  if (quiz.drop_date && !dropOptions.includes(quiz.drop_date)) dropOptions.unshift(quiz.drop_date);
  const questionCount = questions?.length ?? 0;
  const answersFor = new Map((keys ?? []).map((k) => [k.question_id, (k.answers as string[]).join("\n")]));

  return (
    <div className="stack-lg">
      <div className="stack">
        <p className="small">
          <Link href="/admin">All quizzes</Link>
        </p>
        <h1>{quiz.title}</h1>
        <p className="muted">
          {STATUS_TEXT[status]}{" "}
          {quiz.published && <Link href={`/q/${id}`}>View as a player</Link>}
        </p>
        {quiz.author_id && (
          <p className="muted small">Made from a player&apos;s round. The player who wrote it can&apos;t play it.</p>
        )}
      </div>

      {sp.error && (
        <p className="form-error" role="alert">
          {String(sp.error)}
        </p>
      )}

      {/* ---------------- Details ---------------- */}
      <form action={updateQuiz.bind(null, id)} className="panel stack">
        <h2>Details</h2>
        <div className="field">
          <label htmlFor="title">Title</label>
          <input id="title" name="title" className="input" required maxLength={120} defaultValue={quiz.title} />
        </div>
        <div className="field">
          <label htmlFor="description">Description</label>
          <textarea id="description" name="description" className="textarea" defaultValue={quiz.description} />
          <span className="hint">Optional. Shown on the quiz page before players start.</span>
        </div>
        <div className="field">
          <label htmlFor="drop_date">Drop day</label>
          <select id="drop_date" name="drop_date" className="input" defaultValue={quiz.drop_date ?? ""}>
            <option value="">Not scheduled</option>
            {dropOptions.map((d) => (
              <option key={d} value={d}>
                {formatDropDay(d)}
                {d === quiz.drop_date ? " (current)" : ""}
              </option>
            ))}
          </select>
          <span className="hint">
            Quizzes drop Monday, Wednesday, and Friday at midnight Eastern, one per day. Days that
            already have a quiz aren&apos;t listed.
          </span>
        </div>
        <label className="checkbox">
          <input type="checkbox" name="published" defaultChecked={quiz.published} />
          Published
        </label>
        {!quiz.published && questionCount !== QUIZ_SIZE && (
          <p className="hint">
            Add all {QUIZ_SIZE} questions before publishing ({questionCount} so far).
          </p>
        )}
        <div className="row-actions">
          <SubmitButton pendingText="Saving…">Save details</SubmitButton>
          {sp.saved === "details" && <span className="muted small" role="status">Saved.</span>}
        </div>
      </form>

      {/* ---------------- Questions ---------------- */}
      <section className="stack-lg">
        <div className="stack">
          <h2>
            Questions ({questionCount}/{QUIZ_SIZE})
          </h2>
          <p className="muted small">
            Put each accepted answer on its own line. Marking ignores capital letters, punctuation, extra
            spaces, and a leading &ldquo;the&rdquo;, &ldquo;a&rdquo; or &ldquo;an&rdquo;, and treats
            &ldquo;&amp;&rdquo; as &ldquo;and&rdquo;. Add spelling variants and nicknames as extra lines.
          </p>
          {status === "open" && (attempts?.length ?? 0) > 0 && (
            <p className="notice small">
              People have already played this quiz. Scores are saved when someone hands in, so editing
              answers now won&apos;t re-mark earlier submissions.
            </p>
          )}
        </div>

        {(questions ?? []).map((q, i) => {
          const img = imageUrl(q.image_path);
          return (
            <div key={q.id} id={`q-${q.id}`} className="admin-q stack">
              <div className="admin-q-head">
                <h3>Question {i + 1}</h3>
                <div className="row-actions">
                  <form action={moveQuestion.bind(null, id, q.id, "up")}>
                    <button className="button secondary small-btn" disabled={i === 0} aria-label={`Move question ${i + 1} up`}>
                      Up
                    </button>
                  </form>
                  <form action={moveQuestion.bind(null, id, q.id, "down")}>
                    <button
                      className="button secondary small-btn"
                      disabled={i === (questions?.length ?? 0) - 1}
                      aria-label={`Move question ${i + 1} down`}
                    >
                      Down
                    </button>
                  </form>
                  <form action={deleteQuestion.bind(null, id, q.id)}>
                    <button
                      className="button danger small-btn"
                      disabled={quiz.published}
                      title={quiz.published ? "Unpublish to remove a question" : undefined}
                      aria-label={`Delete question ${i + 1}`}
                    >
                      Delete
                    </button>
                  </form>
                </div>
              </div>
              <form action={updateQuestion.bind(null, id, q.id)} className="stack">
                <div className="field">
                  <label htmlFor={`prompt-${q.id}`}>Question</label>
                  <textarea id={`prompt-${q.id}`} name="prompt" className="textarea" required defaultValue={q.prompt} />
                </div>
                <div className="field">
                  <label htmlFor={`answers-${q.id}`}>Accepted answers</label>
                  <textarea
                    id={`answers-${q.id}`}
                    name="answers"
                    className="textarea"
                    required
                    defaultValue={answersFor.get(q.id) ?? ""}
                  />
                </div>
                <div className="field">
                  <span className="label">Image</span>
                  {img && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" className="thumb" />
                  )}
                  <input type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp" aria-label={`Image for question ${i + 1}`} />
                  {img && (
                    <label className="checkbox">
                      <input type="checkbox" name="remove_image" /> Remove image
                    </label>
                  )}
                </div>
                <div className="row-actions">
                  <SubmitButton className="button small-btn" pendingText="Saving…">
                    Save question
                  </SubmitButton>
                  {sp.saved === q.id && <span className="muted small" role="status">Saved.</span>}
                </div>
              </form>
            </div>
          );
        })}

        {questionCount < QUIZ_SIZE ? (
        <form id="add" action={addQuestion.bind(null, id)} className="panel stack">
          <h3>
            Add question {questionCount + 1} of {QUIZ_SIZE}
          </h3>
          <div className="field">
            <label htmlFor="new-prompt">Question</label>
            <textarea id="new-prompt" name="prompt" className="textarea" required placeholder="Which planet has the most moons?" />
          </div>
          <div className="field">
            <label htmlFor="new-answers">Accepted answers</label>
            <textarea id="new-answers" name="answers" className="textarea" required placeholder={"Saturn"} />
            <span className="hint">One per line.</span>
          </div>
          <div className="field">
            <label htmlFor="new-image">Image (optional)</label>
            <input id="new-image" type="file" name="image" accept="image/png,image/jpeg,image/gif,image/webp" />
            <span className="hint">PNG, JPEG, GIF, or WebP, up to 4 MB.</span>
          </div>
          <div className="row-actions">
            <SubmitButton pendingText="Adding…">Add question</SubmitButton>
            {sp.saved === "added" && <span className="muted small" role="status">Question added.</span>}
          </div>
        </form>
        ) : (
          <p id="add" className="muted small" role="status">
            {sp.saved === "added" ? "Question added. " : ""}All {QUIZ_SIZE} questions are in.
            {!quiz.published && " Pick a drop day and publish when you're ready."}
          </p>
        )}
      </section>

      {/* ---------------- Submissions ---------------- */}
      <section id="submissions" className="stack">
        <h2>Submissions ({attempts?.filter((a) => a.submitted_at).length ?? 0})</h2>
        {(attempts?.length ?? 0) === 0 ? (
          <p className="muted">No one has started this quiz yet.</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th scope="col">Player</th>
                <th scope="col" className="right-col">Score</th>
                <th scope="col" className="right-col">Time</th>
                <th scope="col">Submitted</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {(attempts ?? []).map((a) => {
                const name = (a.profiles as unknown as { display_name: string } | null)?.display_name ?? "Unknown";
                return (
                  <tr key={a.id}>
                    <td>{name}</td>
                    <td className="right-col">{a.submitted_at ? `${a.score}/${quiz.question_count}` : "–"}</td>
                    <td className="right-col muted">
                      {a.submitted_at
                        ? formatDuration(new Date(a.submitted_at).getTime() - new Date(a.started_at).getTime())
                        : ""}
                    </td>
                    <td className="muted small">
                      {a.submitted_at ? <LocalTime iso={a.submitted_at} /> : "In progress"}
                    </td>
                    <td className="right-col">
                      <form action={deleteAttempt.bind(null, id, a.id)}>
                        <button className="link-button small" aria-label={`Reset ${name}'s attempt`}>
                          Reset
                        </button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="muted small">Resetting an attempt deletes it, so that player can take the quiz again.</p>
      </section>

      {/* ---------------- Danger ---------------- */}
      <form action={deleteQuiz.bind(null, id)} className="stack" style={{ borderTop: "1px solid var(--rule)", paddingTop: "1.5rem" }}>
        <h2>Delete quiz</h2>
        <label className="checkbox">
          <input type="checkbox" name="confirm" required /> Delete this quiz, its questions, and every submission
        </label>
        <div>
          <SubmitButton className="button danger" pendingText="Deleting…">
            Delete quiz
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
