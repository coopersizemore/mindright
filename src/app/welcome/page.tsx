import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, safeNext } from "@/lib/session";
import { NameForm } from "./name-form";

export const metadata: Metadata = { title: "Your name" };

export default async function WelcomePage({ searchParams }: PageProps<"/welcome">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const { user, profile } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent("/welcome")}`);

  return (
    <div className="stack-lg" style={{ maxWidth: "26rem" }}>
      <div className="intro">
        <h1>{profile ? "Your name" : "What should we call you?"}</h1>
        <p>
          {profile
            ? "Change the name shown next to your scores."
            : "Pick a name for the leaderboard. You can change it later."}
        </p>
      </div>
      <NameForm next={next} current={profile?.display_name} />
      {user.email && <p className="muted small">Signed in as {user.email}</p>}
    </div>
  );
}
