import type { Metadata } from "next";
import Link from "next/link";
import { getSession } from "@/lib/session";
import { LocalTime } from "@/components/local-time";
import { CategoryForm, RoundForm } from "./forms";
import { withdrawSuggestion } from "./actions";

export const metadata: Metadata = { title: "Suggest a quiz" };

const STATUS_TEXT = { pending: "Waiting for review", used: "Picked", dismissed: "Not picked" };
type Status = keyof typeof STATUS_TEXT;

export default async function SuggestPage({ searchParams }: PageProps<"/suggest">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await getSession();

  const intro = (
    <div className="intro">
      <h1>Suggest a quiz.</h1>
      <p>
        Ask for a category you&apos;d like to see, or write a whole round yourself. The best ones
        make it into the Monday, Wednesday, and Friday drops.
      </p>
    </div>
  );

  if (!user || !profile) {
    return (
      <div className="stack-lg">
        {intro}
        <Link href={user ? "/welcome?next=/suggest" : "/login?next=/suggest"} className="button">
          {user ? "Choose a name to suggest" : "Sign in to suggest"}
        </Link>
      </div>
    );
  }

  const [{ data: categories }, { data: rounds }] = await Promise.all([
    supabase
      .from("category_requests")
      .select("id, category, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("round_submissions")
      .select("id, title, status, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
  ]);

  const mine = [
    ...(categories ?? []).map((c) => ({ kind: "category" as const, id: c.id, label: c.category, status: c.status as Status, created_at: c.created_at })),
    ...(rounds ?? []).map((r) => ({ kind: "round" as const, id: r.id, label: r.title, status: r.status as Status, created_at: r.created_at })),
  ].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="stack-lg">
      {intro}

      {sp.sent && (
        <p className="notice" role="status">
          Thanks! Your {sp.sent === "round" ? "round" : "category request"} has been sent.
        </p>
      )}

      <CategoryForm />
      <RoundForm />

      <section id="yours" className="stack">
        <h2>Your suggestions</h2>
        {mine.length === 0 ? (
          <p className="muted">Nothing yet.</p>
        ) : (
          <table className="board">
            <thead>
              <tr>
                <th scope="col">Suggestion</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {mine.map((m) => (
                <tr key={`${m.kind}-${m.id}`}>
                  <td>
                    {m.label}
                    <span className="muted small">
                      {" "}
                      {m.kind === "round" ? "Round" : "Category"} · <LocalTime iso={m.created_at} withTime={false} />
                    </span>
                  </td>
                  <td className="muted small">{STATUS_TEXT[m.status]}</td>
                  <td className="right-col">
                    {m.status === "pending" && (
                      <form action={withdrawSuggestion.bind(null, m.kind, m.id)}>
                        <button className="link-button small" aria-label={`Withdraw ${m.label}`}>
                          Withdraw
                        </button>
                      </form>
                    )}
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
