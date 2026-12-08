import Link from "next/link";
import { getSession } from "@/lib/session";
import { BrainMark } from "@/components/brain-mark";

export async function SiteHeader() {
  const { user, profile, isAdmin } = await getSession();

  return (
    <header className="site-header">
      <div className="string-lights" aria-hidden="true" />
      <div className="site-header-row">
        <Link href="/" className="neon-sign" aria-label="Mindright home">
          <BrainMark className="neon-brain" />
          <span className="neon-word">Mindright</span>
        </Link>
        <nav className="site-nav" aria-label="Main">
          <Link href="/leaderboard">Leaderboard</Link>
          <Link href="/leagues">Leagues</Link>
          <Link href="/suggest">Suggest</Link>
          {isAdmin && <Link href="/admin">Admin</Link>}
          {user ? (
            <>
              <Link href="/welcome">{profile ? profile.display_name : "Choose a name"}</Link>
              <form action="/auth/signout" method="post">
                <button type="submit" className="link-button">Sign out</button>
              </form>
            </>
          ) : (
            <Link href="/login" className="nav-cta">Sign in</Link>
          )}
        </nav>
      </div>
    </header>
  );
}
