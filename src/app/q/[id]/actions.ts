"use server";

import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export async function startQuiz(quizId: string) {
  const { supabase, user, profile } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/q/${quizId}`)}`);
  if (!profile) redirect(`/welcome?next=${encodeURIComponent(`/q/${quizId}`)}`);

  const { error } = await supabase.rpc("start_attempt", { p_quiz_id: quizId });
  if (error) redirect(`/q/${quizId}?error=${encodeURIComponent(error.message)}`);
  redirect(`/q/${quizId}/play`);
}

export type SubmitState = { error?: string };

export async function submitQuiz(
  quizId: string,
  _prev: SubmitState,
  formData: FormData,
): Promise<SubmitState> {
  const { supabase, user } = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/q/${quizId}/play`)}`);

  const responses: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("a_") && typeof value === "string") {
      responses[key.slice(2)] = value.slice(0, 500);
    }
  }

  const { error } = await supabase.rpc("submit_attempt", {
    p_quiz_id: quizId,
    p_responses: responses,
  });

  if (error) {
    if (error.message.includes("already submitted")) redirect(`/q/${quizId}/results`);
    return { error: error.message };
  }

  redirect(`/q/${quizId}/results`);
}
