import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { imageUrl, quizStatus, type Quiz } from "@/lib/quiz";
import { PlayForm } from "./play-form";

export const metadata: Metadata = { title: "Playing" };

export default async function PlayPage({ params }: PageProps<"/q/[id]/play">) {
  const { id } = await params;
  const { supabase, user } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/q/${id}`)}`);

  const { data: quiz } = await supabase.from("quizzes").select("*").eq("id", id).maybeSingle();
  if (!quiz) notFound();

  const { data: attempt } = await supabase
    .from("attempts")
    .select("id, started_at, submitted_at")
    .eq("quiz_id", id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!attempt) redirect(`/q/${id}`);
  if (attempt.submitted_at) redirect(`/q/${id}/results`);
  if (quizStatus(quiz as Quiz) !== "open") redirect(`/q/${id}`);

  const { data: questions } = await supabase
    .from("questions")
    .select("id, position, prompt, image_path")
    .eq("quiz_id", id)
    .order("position");

  return (
    <PlayForm
      quizId={id}
      attemptId={attempt.id}
      title={(quiz as Quiz).title}
      description={(quiz as Quiz).description}
      startedAt={attempt.started_at}
      questions={(questions ?? []).map((q) => ({
        id: q.id,
        prompt: q.prompt,
        image: imageUrl(q.image_path),
      }))}
    />
  );
}
