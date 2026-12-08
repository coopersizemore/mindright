import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import type { League } from "@/lib/leagues";
import { CreateLeagueForm } from "./forms";

export const metadata: Metadata = { title: "Leagues" };

export default async function LeaguesPage({ searchParams }: PageProps<"/leagues">) {
  const sp = await searchParams;
  const { supabase, user, profile } = await getSession();
  if (!user) redirect("/login?next=/leagues");
  if (!profile) redirect("/welcome?next=/leagues");

  // RLS only returns leagues this player is a current member of.
  const [{ data: leagues }, { data: counts }] = await Promise.all([
    supabase.from("leagues").select("*").order("created_at"),
    supabase.from("league_members").select("league_id").is("removed_at", null),
  ]);
  const size = new Map<string, number>();
  for (const c of counts ?? []) size.set(c.league_id, (size.get(c.league_id) ?? 0) + 1);
  const mine = (leagues ?? []) as League[];

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>Leagues</h1>
        <p>
          A league is a private leaderboard for you and your friends. Everyone plays the same daily
          round; the league ranks just the people in it.
        </p>
      </div>

      {sp.left && <p className="notice" role="status">You left the league.</p>}
      {sp.deleted && <p className="notice" role="status">League deleted.</p>}

      <div className="league-layout">
        <section aria-labelledby="your-leagues">
          <h2 id="your-leagues" className="section-title">
            Your leagues
          </h2>
          {mine.length === 0 ? (
            <p className="muted" style={{ marginTop: "1rem" }}>
              You&apos;re not in any leagues yet. Start one, or ask a friend for their invite link.
            </p>
          ) : (
            <ul className="table-tents">
              {mine.map((l) => {
                const n = size.get(l.id) ?? 1;
                return (
                  <li key={l.id}>
                    <Link href={`/leagues/${l.id}`} className="table-tent">
                      <span className="table-tent-name">{l.name}</span>
                      <span className="table-tent-meta">
                        {n} {n === 1 ? "player" : "players"}
                        {l.owner_id === user.id && ", you run it"}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <CreateLeagueForm />
      </div>
    </div>
  );
}
