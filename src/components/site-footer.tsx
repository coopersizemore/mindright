import Link from "next/link";
import { CONTACT_EMAIL } from "@/lib/site";

const PENNANTS = ["#c8233a", "#1f3f8f", "#f5b02e", "#1d7a4a", "#ff5ca8", "#f2ede2", "#c8233a", "#1f3f8f", "#f5b02e"];

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="pennants" aria-hidden="true">
        {PENNANTS.map((c, i) => (
          <span key={i} style={{ background: c }} />
        ))}
      </div>
      <nav aria-label="Legal" className="small">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
        <a href={`mailto:${CONTACT_EMAIL}`}>Contact</a>
      </nav>
    </footer>
  );
}
