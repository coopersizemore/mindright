import type { Metadata } from "next";
import Link from "next/link";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = { title: "Terms of service" };

export default function TermsPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

  return (
    <article className="legal">
      <h1>Terms of service</h1>
      <p className="muted">Last updated {LEGAL_UPDATED}</p>

      <p>
        These terms apply when you use Mindright (mindright.coopersizemore.dev). By signing in,
        you agree to them.
      </p>

      <h2>Your account</h2>
      <ul>
        <li>You sign in with Google. You are responsible for activity on your account.</li>
        <li>You need to be at least 13 years old to sign in.</li>
        <li>
          Your display name appears on public leaderboards. Do not choose a name that is
          offensive, impersonates someone else, or contains personal information about others.
        </li>
      </ul>

      <h2>Playing fairly</h2>
      <ul>
        <li>One account per person.</li>
        <li>
          Do not try to get answers ahead of time, interfere with scoring, or attack or overload
          the site.
        </li>
      </ul>
      <p>
        We may rename, reset scores for, or remove accounts that break these rules, at our
        discretion.
      </p>

      <h2>The service</h2>
      <p>
        Mindright is a free hobby project, provided &quot;as is&quot; without warranties of any
        kind. Quizzes, scores, and the site itself may change or go offline at any time. Quiz
        marking is automatic and may occasionally be wrong. To the extent the law allows, we are
        not liable for any loss arising from your use of the site.
      </p>

      <h2>Privacy</h2>
      <p>
        See the <Link href="/privacy">privacy policy</Link> for what we collect and how to have it
        deleted.
      </p>

      <h2>Changes</h2>
      <p>
        If these terms change, we will update this page and the date at the top. Continuing to use
        Mindright after a change means you accept the new terms.
      </p>

      <h2>Contact</h2>
      <p>Questions: {mail}.</p>
    </article>
  );
}
