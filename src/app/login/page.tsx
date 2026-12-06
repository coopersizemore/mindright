import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSession, safeNext } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const { user } = await getSession();
  if (user) redirect(next);

  return (
    <div className="stack-lg" style={{ maxWidth: "26rem" }}>
      <div className="intro">
        <h1>Sign in</h1>
        <p>Sign in to play quizzes and get your name on the leaderboard.</p>
      </div>
      {sp.error && (
        <p className="form-error" role="alert">
          That sign-in link didn&apos;t work. It may have expired or been opened in a different
          browser. Send yourself a new one.
        </p>
      )}
      <LoginForm next={next} />
    </div>
  );
}
