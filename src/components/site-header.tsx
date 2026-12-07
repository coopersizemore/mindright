import Link from "next/link";
import { getSession } from "@/lib/session";

export async function SiteHeader() {
  const { user, profile, isAdmin } = await getSession();

  return (
    <header className="site-header">
      <Link href="/" className="wordmark" aria-label="Mindright home">
        mindright<span className="tick" aria-hidden="true">✓</span>
      </Link>
      <nav className="site-nav" aria-label="Main">
        <Link href="/leaderboard">Leaderboard</Link>
        <Link href="/suggest">Suggest</Link>
        {isAdmin && <Link href="/admin">Admin</Link>}
        {user ? (
          <>
            {profile ? (
              <Link href="/welcome">{profile.display_name}</Link>
            ) : (
              <Link href="/welcome">Choose a name</Link>
            )}
            <form action="/auth/signout" method="post">
              <button type="submit" className="link-button">Sign out</button>
            </form>
          </>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </nav>
    </header>
  );
}
