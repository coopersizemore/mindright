import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { quizStatus, type Quiz } from "@/lib/quiz";
import { Leaderboard, type BoardRow } from "@/components/leaderboard";
import { LocalTime } from "@/components/local-time";
import { SubmitButton } from "@/components/submit-button";
import { startQuiz } from "./actions";

async function loadQuiz(id: string) {
  const { supabase } = await getSession();
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await supabase.from("quizzes").select("*").eq("id", id).maybeSingle();
  return data as Quiz | null;
}

export async function generateMetadata({ params }: PageProps<"/q/[id]">): Promise<Metadata> {
  const quiz = await loadQuiz((await params).id);
  return { title: quiz?.title ?? "Quiz" };
}

export default async function QuizPage({ params, searchParams }: PageProps<"/q/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, user, profile } = await getSession();
  const quiz = await loadQuiz(id);
  if (!quiz) notFound();

  const status = quizStatus(quiz);

  const [{ data: attempt }, { data: board }] = await Promise.all([
    user
      ? supabase
          .from("attempts")
          .select("id, score, submitted_at")
          .eq("quiz_id", id)
          .eq("user_id", user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("quiz_leaderboard")
      .select("user_id, display_name, rank, score, duration_ms")
      .eq("quiz_id", id)
      .order("rank")
      .order("submitted_at")
      .limit(100),
  ]);

  const start = startQuiz.bind(null, id);
  const next = encodeURIComponent(`/q/${id}`);

  let action: React.ReactNode;
  if (attempt?.submitted_at) {
    action = (
      <div className="stack">
        <p>
          You scored <strong>{attempt.score}</strong> out of {quiz.question_count}.
        </p>
        <Link href={`/q/${id}/results`} className="button">
          See your answers
        </Link>
      </div>
    );
  } else if (user && quiz.author_id === user.id) {
    action = (
      <p className="notice">
        You wrote this round, so you can&apos;t play it. Thanks for submitting it!
      </p>
    );
  } else if (attempt && status === "open") {
    action = (
      <Link href={`/q/${id}/play`} className="button">
        Continue quiz
      </Link>
    );
  } else if (status === "open") {
    action = !user ? (
      <Link href={`/login?next=${next}`} className="button">
        Sign in to play
      </Link>
    ) : !profile ? (
      <Link href={`/welcome?next=${next}`} className="button">
        Choose a name to play
      </Link>
    ) : (
      <form action={start} className="stack">
        <SubmitButton pendingText="Starting…" disabled={quiz.question_count === 0}>
          Start quiz
        </SubmitButton>
        <p className="muted small">
          The clock starts when you press start. You get one attempt; ties go to whoever
          finished faster.
        </p>
      </form>
    );
  } else if (status === "upcoming" && quiz.opens_at) {
    action = (
      <p className="notice">
        Opens <LocalTime iso={quiz.opens_at} />.
      </p>
    );
  } else {
    action = <p className="notice">This quiz has closed.</p>;
  }

  return (
    <div className="stack-lg">
      <div className="intro">
        <h1>{quiz.title}</h1>
        {quiz.description && <p style={{ whiteSpace: "pre-wrap" }}>{quiz.description}</p>}
        <p className="small" style={{ fontSize: "var(--step--1)" }}>
          {quiz.question_count} questions
          {quiz.closes_at && status === "open" && (
            <>
              . Closes <LocalTime iso={quiz.closes_at} />
            </>
          )}
        </p>
      </div>

      {sp.error && (
        <p className="form-error" role="alert">
          {String(sp.error)}
        </p>
      )}

      {action}

      <Leaderboard
        caption="Leaderboard"
        rows={(board ?? []) as BoardRow[]}
        currentUserId={user?.id}
        outOf={quiz.question_count}
        empty="Nobody has finished this quiz yet."
      />
    </div>
  );
}
