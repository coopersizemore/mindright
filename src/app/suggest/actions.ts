"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { QUIZ_SIZE } from "@/lib/quiz";

export type SuggestState = { error?: string; values?: Record<string, string> };

function str(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

async function requirePlayer() {
  const session = await getSession();
  if (!session.user) redirect("/login?next=/suggest");
  if (!session.profile) redirect("/welcome?next=/suggest");
  return { supabase: session.supabase, userId: session.user.id };
}

export async function requestCategory(_prev: SuggestState, formData: FormData): Promise<SuggestState> {
  const { supabase, userId } = await requirePlayer();
  const category = str(formData, "category").replace(/\s+/g, " ");
  const note = str(formData, "note");
  const values = { category, note };

  if (category.length < 2 || category.length > 80) return { error: "Use between 2 and 80 characters.", values };
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values };

  const { error } = await supabase.from("category_requests").insert({ user_id: userId, category, note });
  if (error) return { error: error.message, values };

  revalidatePath("/suggest");
  redirect("/suggest?sent=category#yours");
}

export async function submitRound(_prev: SuggestState, formData: FormData): Promise<SuggestState> {
  const { supabase, userId } = await requirePlayer();
  const values: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value === "string" && !key.startsWith("$")) values[key] = value;
  }

  const title = str(formData, "title");
  const note = str(formData, "note");
  if (!title || title.length > 120) return { error: "Give the round a title (up to 120 characters).", values };
  if (note.length > 500) return { error: "Keep the note under 500 characters.", values };

  const questions: { prompt: string; answers: string[] }[] = [];
  for (let i = 0; i < QUIZ_SIZE; i++) {
    const prompt = str(formData, `prompt_${i}`);
    const answers = Array.from(
      new Set(
        str(formData, `answers_${i}`)
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean),
      ),
    );
    if (!prompt) return { error: `Question ${i + 1} is empty.`, values };
    if (prompt.length > 1000) return { error: `Question ${i + 1} is too long (1000 characters max).`, values };
    if (answers.length === 0) return { error: `Question ${i + 1} needs at least one accepted answer.`, values };
    if (answers.length > 20) return { error: `Question ${i + 1} has more than 20 accepted answers.`, values };
    if (answers.some((a) => a.length > 200)) {
      return { error: `Keep each accepted answer for question ${i + 1} under 200 characters.`, values };
    }
    questions.push({ prompt, answers });
  }

  const { error } = await supabase
    .from("round_submissions")
    .insert({ user_id: userId, title, note, questions });
  if (error) return { error: error.message, values };

  revalidatePath("/suggest");
  redirect("/suggest?sent=round#yours");
}

export async function withdrawSuggestion(kind: "category" | "round", id: string) {
  const { supabase } = await requirePlayer();
  // RLS only lets players delete their own pending suggestions.
  await supabase
    .from(kind === "category" ? "category_requests" : "round_submissions")
    .delete()
    .eq("id", id)
    .eq("status", "pending");
  revalidatePath("/suggest");
  redirect("/suggest#yours");
}
