import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE } from "@/lib/quiz";
import { formatWeek, todayInDropZone, weekStart } from "@/lib/schedule";
import { inviteUrl, isUuid, LEAGUE_MAX_MEMBERS, rankWithin, type League } from "@/lib/leagues";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";
import { deleteLeague, leaveLeague, letBackIn, removeMember } from "../actions";
import { ConfirmButton, CopyInvite, RenameLeagueForm } from "../forms";

type Member = {
  user_id: string;
  joined_at: string;
  removed_at: string | null;
  profiles: { display_name: string } | null;
};

async function loadLeague(id: string) {
  if (!isUuid(id)) return null;
  const { supabase } = await getSession();
  const { data } = await supabase.from("leagues").select("*").eq("id", id).maybeSingle();
  return data as League | null;
}

export async function generateMetadata({ params }: PageProps<"/leagues/[id]">): Promise<Metadata> {
  const league = await loadLeague((await params).id);
  return { title: league?.name ?? "League" };
}

function played(n: number) {
  return `${n} ${n === 1 ? "quiz" : "quizzes"}`;
}

export default async function LeaguePage({ params, searchParams }: PageProps<"/leagues/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, user } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/leagues/${id}`)}`);

  // RLS hides leagues you're not in, so outsiders and removed players get a 404.
  const league = await loadLeague(id);
  if (!league) notFound();
  const isOwner = league.owner_id === user.id;

  const { data: memberData } = await supabase
    .from("league_members")
    .select("user_id, joined_at, removed_at, profiles(display_name)")
    .eq("league_id", id)
    .order("joined_at");
  const members = (memberData ?? []) as unknown as Member[];
  const current = members.filter((m) => !m.removed_at);
  const removed = members.filter((m) => m.removed_at);
  const ids = current.map((m) => m.user_id);

  const thisWeek = weekStart(todayInDropZone());
  const [{ data: weekly }, { data: totals }, { data: averages }] = await Promise.all([
    supabase
      .from("weekly_leaderboard")
      .select("user_id, display_name, rank, total_score, quizzes_played, total_duration_ms")
      .eq("week_start", thisWeek)
      .in("user_id", ids),
    supabase
      .from("overall_leaderboard")
      .select("user_id, display_name, rank, total_score, quizzes_played, total_duration_ms")
      .in("user_id", ids),
    supabase
      .from("average_leaderboard")
      .select("user_id, display_name, rank, avg_score, quizzes_played, avg_duration_ms")
      .in("user_id", ids),
  ]);

  const weekRows = rankWithin(
    (weekly ?? []).map<BoardRow>((r) => ({
      user_id: r.user_id,
      display_name: r.display_name,
      rank: r.rank,
      score: r.total_score,
      duration_ms: r.total_duration_ms,
      detail: played(r.quizzes_played),
    })),
  );
  const totalRows = rankWithin(
    (totals ?? []).map<BoardRow>((r) => ({
      user_id: r.user_id,
      display_name: r.display_name,
      rank: r.rank,
      score: r.total_score,
      duration_ms: r.total_duration_ms,
      detail: played(r.quizzes_played),
    })),
  );
  const averageRows = rankWithin(
    (averages ?? []).map<BoardRow>((r) => ({
      user_id: r.user_id,
      display_name: r.display_name,
      rank: r.rank,
      score: Number(r.avg_score).toFixed(2),
      duration_ms: r.avg_duration_ms,
      detail: played(r.quizzes_played),
    })),
  );

  const ownerName = members.find((m) => m.user_id === league.owner_id)?.profiles?.display_name;
  const full = current.length >= LEAGUE_MAX_MEMBERS;

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1 className="league-title">{league.name}</h1>
        <p>
          {current.length} {current.length === 1 ? "player" : "players"}. Run by{" "}
          {isOwner ? "you" : (ownerName ?? "someone")}.
        </p>
      </div>

      {sp.error && (
        <p className="form-error" role="alert">
          {String(sp.error)}
        </p>
      )}

      <section className="invite-ticket" aria-labelledby="invite-title">
        <h2 id="invite-title">{sp.created ? "Your league is ready. Invite your friends." : "Invite friends"}</h2>
        <p>
          {full
            ? `This league is full (${LEAGUE_MAX_MEMBERS} players). Nobody else can join until someone leaves.`
            : "Anyone in the league can share this link. Whoever opens it can join."}
        </p>
        <CopyInvite url={inviteUrl(league.invite_code)} />
      </section>

      <div className="boards">
        <Leaderboard
          caption={`This week, ${formatWeek(thisWeek)}`}
          rows={weekRows}
          currentUserId={user.id}
          scoreLabel="Correct"
          empty="Nobody in this league has played this week's rounds yet."
        />
        <Leaderboard
          caption="All-time total correct"
          rows={totalRows}
          currentUserId={user.id}
          scoreLabel="Correct"
          empty="Nobody in this league has finished a quiz yet."
        />
        <Leaderboard
          caption={`All-time average out of ${QUIZ_SIZE}`}
          rows={averageRows}
          currentUserId={user.id}
          scoreLabel="Average"
          timeLabel="Avg time"
          outOf={QUIZ_SIZE}
          empty="Nobody in this league has finished a quiz yet."
        />

        <section className="panel stack" aria-labelledby="roster-title">
          <h2 id="roster-title">Players</h2>
          <ul className="roster">
            {current.map((m) => (
              <li key={m.user_id}>
                <span>
                  {m.profiles?.display_name ?? "Unknown player"}
                  {m.user_id === league.owner_id && <span className="muted small"> (owner)</span>}
                  {m.user_id === user.id && m.user_id !== league.owner_id && (
                    <span className="muted small"> (you)</span>
                  )}
                </span>
                {isOwner && m.user_id !== user.id && (
                  <form action={removeMember.bind(null, id, m.user_id)}>
                    <ConfirmButton
                      className="link-button small"
                      message={`Remove ${m.profiles?.display_name ?? "this player"}? They won't be able to rejoin with the invite link unless you let them back in.`}
                    >
                      Remove
                    </ConfirmButton>
                  </form>
                )}
              </li>
            ))}
          </ul>

          {isOwner && removed.length > 0 && (
            <>
              <h3>Removed</h3>
              <p className="muted small">
                These players can&apos;t rejoin with the invite link. Letting someone back in means
                they can use the link again.
              </p>
              <ul className="roster">
                {removed.map((m) => (
                  <li key={m.user_id}>
                    <span className="muted">{m.profiles?.display_name ?? "Unknown player"}</span>
                    <form action={letBackIn.bind(null, id, m.user_id)}>
                      <button type="submit" className="link-button small">
                        Let back in
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>

      {isOwner ? (
        <section className="panel stack league-settings" aria-labelledby="settings-title">
          <h2 id="settings-title">League settings</h2>
          <RenameLeagueForm leagueId={id} current={league.name} />
          <form action={deleteLeague.bind(null, id)} className="stack">
            <p className="muted small">
              Deleting the league removes it for everyone. Players keep their scores on the global
              leaderboard.
            </p>
            <ConfirmButton message={`Delete ${league.name} for everyone? This can't be undone.`}>
              Delete league
            </ConfirmButton>
          </form>
        </section>
      ) : (
        <form action={leaveLeague.bind(null, id)}>
          <ConfirmButton
            className="button secondary small-btn"
            message={`Leave ${league.name}? You can rejoin later with the invite link.`}
          >
            Leave league
          </ConfirmButton>
        </form>
      )}
    </div>
  );
}
