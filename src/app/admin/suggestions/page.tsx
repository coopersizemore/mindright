import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/session";
import { LocalTime } from "@/components/local-time";
import { SubmitButton } from "@/components/submit-button";
import { createQuizFromRound, setCategoryStatus, setRoundStatus } from "../actions";

export const metadata: Metadata = { title: "Suggestions" };

type Round = {
  id: string;
  title: string;
  note: string;
  questions: { prompt: string; answers: string[] }[];
  status: "pending" | "used" | "dismissed";
  quiz_id: string | null;
  created_at: string;
  profiles: { display_name: string } | null;
};

type CategoryRequest = {
  id: string;
  category: string;
  note: string;
  status: "pending" | "used" | "dismissed";
  created_at: string;
  profiles: { display_name: string } | null;
};

const STATUS_LABEL = { pending: "Waiting", used: "Used", dismissed: "Dismissed" };

export default async function SuggestionsPage({ searchParams }: PageProps<"/admin/suggestions">) {
  const sp = await searchParams;
  const { supabase } = await requireAdmin();

  const [{ data: roundData }, { data: categoryData }] = await Promise.all([
    supabase
      .from("round_submissions")
      .select("id, title, note, questions, status, quiz_id, created_at, profiles(display_name)")
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("category_requests")
      .select("id, category, note, status, created_at, profiles(display_name)")
      .order("created_at", { ascending: false })
      .limit(300),
  ]);
  const rounds = (roundData ?? []) as unknown as Round[];
  const categories = (categoryData ?? []) as unknown as CategoryRequest[];
  const pendingRounds = rounds.filter((r) => r.status === "pending");
  const handledRounds = rounds.filter((r) => r.status !== "pending");
  const pendingCategories = categories.filter((c) => c.status === "pending");
  const handledCategories = categories.filter((c) => c.status !== "pending");

  return (
    <div className="stack-lg">
      <div className="stack">
        <p className="small">
          <Link href="/admin">All quizzes</Link>
        </p>
        <h1>Player suggestions</h1>
        <p className="muted">
          Turning a round into a quiz creates a draft with all five questions. Check the answers, pick
          a drop day, and publish it like any other quiz.
        </p>
      </div>

      {sp.error && (
        <p className="form-error" role="alert">
          {String(sp.error)}
        </p>
      )}

      {/* ---------------- Rounds ---------------- */}
      <section id="rounds" className="stack-lg">
        <h2>Submitted rounds ({pendingRounds.length} waiting)</h2>
        {pendingRounds.length === 0 && <p className="muted">No rounds waiting.</p>}
        {pendingRounds.map((r) => (
          <article key={r.id} className="panel stack">
            <div className="stack">
              <h3>{r.title}</h3>
              <p className="muted small">
                From {r.profiles?.display_name ?? "a player"} · <LocalTime iso={r.created_at} />
              </p>
              {r.note && <p style={{ whiteSpace: "pre-wrap" }}>{r.note}</p>}
            </div>
            <ol className="stack" style={{ paddingLeft: "1.25rem" }}>
              {r.questions.map((q, i) => (
                <li key={i}>
                  <p style={{ whiteSpace: "pre-wrap" }}>{q.prompt}</p>
                  <p className="muted small">Accepts: {q.answers.join(" · ")}</p>
                </li>
              ))}
            </ol>
            <div className="row-actions">
              <form action={createQuizFromRound.bind(null, r.id)}>
                <SubmitButton className="button small-btn" pendingText="Creating…">
                  Make it a draft quiz
                </SubmitButton>
              </form>
              <form action={setRoundStatus.bind(null, r.id, "dismissed")}>
                <SubmitButton className="button secondary small-btn" pendingText="Dismissing…">
                  Dismiss
                </SubmitButton>
              </form>
            </div>
          </article>
        ))}

        {handledRounds.length > 0 && (
          <table className="board">
            <caption>Reviewed rounds</caption>
            <thead>
              <tr>
                <th scope="col">Round</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {handledRounds.map((r) => (
                <tr key={r.id}>
                  <td>
                    {r.title}
                    <span className="muted small"> {r.profiles?.display_name ?? ""}</span>
                  </td>
                  <td className="muted small">{STATUS_LABEL[r.status]}</td>
                  <td className="right-col">
                    {r.quiz_id ? (
                      <Link href={`/admin/q/${r.quiz_id}`} className="small">
                        Open quiz
                      </Link>
                    ) : (
                      <form action={setRoundStatus.bind(null, r.id, "pending")}>
                        <button className="link-button small">Reopen</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ---------------- Categories ---------------- */}
      <section id="categories" className="stack">
        <h2>Category requests ({pendingCategories.length} waiting)</h2>
        {pendingCategories.length === 0 ? (
          <p className="muted">No requests waiting.</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th scope="col">Category</th>
                <th scope="col">From</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pendingCategories.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.category}</strong>
                    {c.note && (
                      <>
                        <br />
                        <span className="muted small" style={{ whiteSpace: "pre-wrap" }}>
                          {c.note}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="muted small">
                    {c.profiles?.display_name ?? "a player"}
                    <br />
                    <LocalTime iso={c.created_at} withTime={false} />
                  </td>
                  <td className="right-col">
                    <div className="row-actions" style={{ justifyContent: "flex-end" }}>
                      <form action={setCategoryStatus.bind(null, c.id, "used")}>
                        <button className="link-button small">Mark used</button>
                      </form>
                      <form action={setCategoryStatus.bind(null, c.id, "dismissed")}>
                        <button className="link-button small">Dismiss</button>
                      </form>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {handledCategories.length > 0 && (
          <table className="board">
            <caption>Reviewed requests</caption>
            <tbody>
              {handledCategories.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.category}
                    <span className="muted small"> {c.profiles?.display_name ?? ""}</span>
                  </td>
                  <td className="muted small">{STATUS_LABEL[c.status]}</td>
                  <td className="right-col">
                    <form action={setCategoryStatus.bind(null, c.id, "pending")}>
                      <button className="link-button small">Reopen</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
