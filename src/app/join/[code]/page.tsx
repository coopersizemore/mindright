import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { SubmitButton } from "@/components/submit-button";
import { joinLeague } from "@/app/leagues/actions";

export const metadata: Metadata = { title: "Join a league" };

type Invite = {
  league_id: string;
  name: string;
  owner_name: string;
  member_count: number;
  status: "member" | "removed" | "full" | "open" | "signed_out";
};

export default async function JoinPage({ params, searchParams }: PageProps<"/join/[code]">) {
  const { code } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f]{12}$/i.test(code)) notFound();

  const { supabase, user, profile } = await getSession();
  const { data } = await supabase.rpc("league_invite", { p_code: code });
  const invite = (data as Invite[] | null)?.[0];

  if (!invite) {
    return (
      <div className="intro stack">
        <h1>That league is gone</h1>
        <p>This invite link doesn&apos;t lead to a league any more. Ask your friend for a new one.</p>
        <p>
          <Link href="/leagues">Start your own league</Link>
        </p>
      </div>
    );
  }
  if (invite.status === "member") redirect(`/leagues/${invite.league_id}`);

  const next = encodeURIComponent(`/join/${code}`);
  let action: React.ReactNode;
  if (invite.status === "signed_out" || !user) {
    action = (
      <Link href={`/login?next=${next}`} className="button big">
        Sign in to join
      </Link>
    );
  } else if (!profile) {
    action = (
      <Link href={`/welcome?next=${next}`} className="button big">
        Choose a name to join
      </Link>
    );
  } else if (invite.status === "removed") {
    action = <p className="notice">The owner removed you from this league, so this link won&apos;t let you back in.</p>;
  } else if (invite.status === "full") {
    action = <p className="notice">This league is full. Leagues hold up to 50 players.</p>;
  } else {
    action = (
      <form action={joinLeague.bind(null, code)}>
        <SubmitButton className="button big" pendingText="Joining…">
          Join {invite.name}
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="join">
      <section className="chalkboard join-board" aria-labelledby="join-title">
        <p className="chalk-kicker">You&apos;re invited to a league</p>
        <h1 id="join-title" className="chalk-title">
          {invite.name}
        </h1>
        <p className="chalk-desc">
          Run by {invite.owner_name}. {invite.member_count}{" "}
          {invite.member_count === 1 ? "player" : "players"} so far.
        </p>
        <p className="chalk-note">
          Play the daily round like normal. The league keeps its own leaderboard of just the people in
          it, and your scores still count on the global board too.
        </p>
        {sp.error && (
          <p className="form-error" role="alert">
            {String(sp.error)}
          </p>
        )}
        <div className="chalk-action">{action}</div>
      </section>
    </div>
  );
}
