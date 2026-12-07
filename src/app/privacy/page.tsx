import type { Metadata } from "next";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  const mail = <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>;

  return (
    <article className="legal">
      <h1>Privacy policy</h1>
      <p className="muted">Last updated {LEGAL_UPDATED}</p>

      <p>
        Mindright (mindright.coopersizemore.dev) is a trivia site: you play timed quizzes, your
        answers are marked, and your score goes on a leaderboard. This page explains what
        information Mindright collects, how it is used, and how to have it deleted.
      </p>

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>From Google, when you sign in:</strong> your name, email address, and profile
          picture URL. Mindright only requests Google&apos;s basic sign-in permissions (email
          and profile). It cannot see your contacts, files, Gmail, or anything else in your
          Google account.
        </li>
        <li>
          <strong>What you enter:</strong> the display name you choose, the answers you type into
          quizzes, and when you start and submit each quiz.
        </li>
        <li>
          <strong>What we work out:</strong> your scores, completion times, and leaderboard
          rankings.
        </li>
        <li>
          <strong>Technical data:</strong> our hosting providers keep standard server logs (such as
          IP address, browser type, and pages requested) for security and troubleshooting.
        </li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To sign you in and keep you signed in.</li>
        <li>To mark your answers and calculate scores and rankings.</li>
        <li>To show leaderboards.</li>
        <li>To keep the site secure and fix problems.</li>
      </ul>
      <p>
        We do not sell your information, use it for advertising, or share it with anyone except
        the service providers listed below.
      </p>

      <h2>What is public</h2>
      <p>
        Your display name, scores, completion times, and rankings appear on public
        leaderboards. Your email address, Google name, profile picture, and typed answers are
        never shown publicly. Site administrators can see your answers in order to run quizzes.
      </p>

      <h2>Google user data</h2>
      <p>
        Mindright&apos;s use of information received from Google APIs adheres to the{" "}
        <a href="https://developers.google.com/terms/api-services-user-data-policy">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Google account data is used only to sign you
        in and identify your account. It is not transferred to others, used for advertising, or
        used to train AI models.
      </p>

      <h2>Cookies</h2>
      <p>
        Mindright uses only the cookies needed to keep you signed in. There are no analytics,
        tracking, or advertising cookies.
      </p>

      <h2>Service providers</h2>
      <ul>
        <li>
          <strong>Supabase</strong> stores the account and quiz data and handles sign-in.
        </li>
        <li>
          <strong>Vercel</strong> hosts the website.
        </li>
        <li>
          <strong>Google</strong> provides sign-in.
        </li>
      </ul>
      <p>These providers may process data in the United States.</p>

      <h2>How long we keep it</h2>
      <p>
        We keep your account and quiz history until you ask us to delete it, so your scores stay
        on the leaderboards.
      </p>

      <h2>Deleting your data</h2>
      <p>
        Email {mail} from the address you sign in with and ask us to delete your account. We will
        delete your account, display name, answers, and scores within 30 days. You can also
        remove Mindright&apos;s access at any time from your{" "}
        <a href="https://myaccount.google.com/connections">Google account settings</a>.
      </p>

      <h2>Children</h2>
      <p>
        Mindright is not directed at children under 13, and we do not knowingly collect
        information from them. If you believe a child under 13 has signed up, email {mail} and we
        will delete the account.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we will update this page and the date at the top.
      </p>

      <h2>Contact</h2>
      <p>Questions about this policy: {mail}.</p>
    </article>
  );
}
