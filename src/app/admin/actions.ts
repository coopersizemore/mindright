"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/session";
import { QUESTION_IMAGE_BUCKET, QUIZ_SIZE } from "@/lib/quiz";
import { isDropDay } from "@/lib/schedule";

function str(fd: FormData, key: string) {
  return String(fd.get(key) ?? "").trim();
}

function parseAnswers(raw: string) {
  return Array.from(
    new Set(
      raw
        .split(/\r?\n/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

function fail(quizId: string, message: string): never {
  redirect(`/admin/q/${quizId}?error=${encodeURIComponent(message)}`);
}

const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

export async function createQuiz(formData: FormData) {
  const { supabase } = await requireAdmin();
  const title = str(formData, "title");
  if (!title) redirect("/admin?error=Give+the+quiz+a+title.");
  const { data, error } = await supabase.from("quizzes").insert({ title }).select("id").single();
  if (error) redirect(`/admin?error=${encodeURIComponent(error.message)}`);
  redirect(`/admin/q/${data.id}`);
}

export async function updateQuiz(quizId: string, formData: FormData) {
  const { supabase } = await requireAdmin();
  const dropDate = str(formData, "drop_date") || null;
  const published = formData.get("published") === "on";
  if (dropDate && !isDropDay(dropDate)) fail(quizId, "Quizzes drop on Mondays, Wednesdays, and Fridays.");

  if (published) {
    if (!dropDate) fail(quizId, "Pick a drop day before publishing.");
    const { data: quiz } = await supabase.from("quizzes").select("question_count").eq("id", quizId).single();
    if ((quiz?.question_count ?? 0) !== QUIZ_SIZE) {
      fail(quizId, `A quiz needs exactly ${QUIZ_SIZE} questions before you can publish it.`);
    }
  }

  const { error } = await supabase
    .from("quizzes")
    .update({
      title: str(formData, "title"),
      description: str(formData, "description"),
      published,
      drop_date: dropDate,
    })
    .eq("id", quizId);
  if (error) {
    if (error.code === "23505") fail(quizId, "Another quiz already drops that day. Pick a different one.");
    fail(quizId, error.message);
  }
  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}?saved=details`);
}

export async function deleteQuiz(quizId: string, formData: FormData) {
  const { supabase } = await requireAdmin();
  if (formData.get("confirm") !== "on") fail(quizId, "Tick the box to confirm deleting the quiz.");
  const { data: files } = await supabase.storage.from(QUESTION_IMAGE_BUCKET).list(quizId);
  if (files?.length) {
    await supabase.storage.from(QUESTION_IMAGE_BUCKET).remove(files.map((f) => `${quizId}/${f.name}`));
  }
  const { error } = await supabase.from("quizzes").delete().eq("id", quizId);
  if (error) fail(quizId, error.message);
  redirect("/admin");
}

async function uploadImage(
  supabase: Awaited<ReturnType<typeof requireAdmin>>["supabase"],
  quizId: string,
  questionId: string,
  file: File,
) {
  const ext = IMAGE_TYPES[file.type];
  if (!ext) fail(quizId, "Images must be PNG, JPEG, GIF, or WebP.");
  if (file.size > 4 * 1024 * 1024) fail(quizId, "Images must be under 4 MB.");
  const path = `${quizId}/${questionId}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage
    .from(QUESTION_IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });
  if (error) fail(quizId, `Image upload failed: ${error.message}`);
  return path;
}

export async function addQuestion(quizId: string, formData: FormData) {
  const { supabase } = await requireAdmin();
  const prompt = str(formData, "prompt");
  const answers = parseAnswers(str(formData, "answers"));
  if (!prompt) fail(quizId, "Write the question first.");
  if (answers.length === 0) fail(quizId, "Add at least one accepted answer.");

  const { data: quiz } = await supabase.from("quizzes").select("question_count").eq("id", quizId).single();
  if ((quiz?.question_count ?? 0) >= QUIZ_SIZE) fail(quizId, `A quiz has exactly ${QUIZ_SIZE} questions.`);

  const { data: last } = await supabase
    .from("questions")
    .select("position")
    .eq("quiz_id", quizId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();

  const { data: q, error } = await supabase
    .from("questions")
    .insert({ quiz_id: quizId, prompt, position: (last?.position ?? 0) + 1 })
    .select("id")
    .single();
  if (error) fail(quizId, error.message);

  const { error: ansErr } = await supabase.from("question_answers").insert({ question_id: q.id, answers });
  if (ansErr) {
    await supabase.from("questions").delete().eq("id", q.id);
    fail(quizId, ansErr.message);
  }

  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    const path = await uploadImage(supabase, quizId, q.id, file);
    await supabase.from("questions").update({ image_path: path }).eq("id", q.id);
  }

  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}?saved=added#add`);
}

export async function updateQuestion(quizId: string, questionId: string, formData: FormData) {
  const { supabase } = await requireAdmin();
  const prompt = str(formData, "prompt");
  const answers = parseAnswers(str(formData, "answers"));
  if (!prompt) fail(quizId, "A question can't be empty.");
  if (answers.length === 0) fail(quizId, "Each question needs at least one accepted answer.");

  const { data: existing } = await supabase
    .from("questions")
    .select("image_path")
    .eq("id", questionId)
    .single();

  let imagePath: string | null = existing?.image_path ?? null;
  const file = formData.get("image");
  const removeImage = formData.get("remove_image") === "on";

  if (file instanceof File && file.size > 0) {
    imagePath = await uploadImage(supabase, quizId, questionId, file);
  } else if (removeImage) {
    imagePath = null;
  }

  const [{ error: qErr }, { error: aErr }] = await Promise.all([
    supabase.from("questions").update({ prompt, image_path: imagePath }).eq("id", questionId),
    supabase.from("question_answers").upsert({ question_id: questionId, answers }),
  ]);
  if (qErr || aErr) fail(quizId, (qErr ?? aErr)!.message);

  if (existing?.image_path && existing.image_path !== imagePath) {
    await supabase.storage.from(QUESTION_IMAGE_BUCKET).remove([existing.image_path]);
  }

  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}?saved=${questionId}#q-${questionId}`);
}

export async function deleteQuestion(quizId: string, questionId: string) {
  const { supabase } = await requireAdmin();
  const { data: quiz } = await supabase.from("quizzes").select("published").eq("id", quizId).single();
  if (quiz?.published) {
    fail(quizId, `Published quizzes need all ${QUIZ_SIZE} questions. Edit this one instead, or unpublish first.`);
  }
  const { data: q } = await supabase.from("questions").select("image_path").eq("id", questionId).single();
  const { error } = await supabase.from("questions").delete().eq("id", questionId);
  if (error) fail(quizId, error.message);
  if (q?.image_path) await supabase.storage.from(QUESTION_IMAGE_BUCKET).remove([q.image_path]);
  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}`);
}

export async function moveQuestion(quizId: string, questionId: string, direction: "up" | "down") {
  const { supabase } = await requireAdmin();
  const { data: list } = await supabase
    .from("questions")
    .select("id, position")
    .eq("quiz_id", quizId)
    .order("position");
  if (!list) return;
  const i = list.findIndex((q) => q.id === questionId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  // Renumber 1..n with the two swapped, so gaps or duplicates heal themselves.
  [list[i], list[j]] = [list[j], list[i]];
  await Promise.all(
    list.map((q, idx) =>
      q.position === idx + 1
        ? null
        : supabase.from("questions").update({ position: idx + 1 }).eq("id", q.id),
    ),
  );
  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}#q-${questionId}`);
}

export async function deleteAttempt(quizId: string, attemptId: string) {
  const { supabase } = await requireAdmin();
  const { error } = await supabase.from("attempts").delete().eq("id", attemptId);
  if (error) fail(quizId, error.message);
  revalidatePath(`/admin/q/${quizId}`);
  redirect(`/admin/q/${quizId}#submissions`);
}

// ---------------------------------------------------------------------------
// Player suggestions
// ---------------------------------------------------------------------------

function failSuggestions(message: string): never {
  redirect(`/admin/suggestions?error=${encodeURIComponent(message)}`);
}

export async function createQuizFromRound(submissionId: string) {
  const { supabase } = await requireAdmin();
  const { data: quizId, error } = await supabase.rpc("create_quiz_from_round", {
    p_submission_id: submissionId,
  });
  if (error) failSuggestions(error.message);
  revalidatePath("/admin/suggestions");
  redirect(`/admin/q/${quizId}`);
}

export async function setRoundStatus(submissionId: string, status: "pending" | "dismissed") {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("round_submissions")
    .update({ status, reviewed_at: status === "pending" ? null : new Date().toISOString() })
    .eq("id", submissionId)
    .is("quiz_id", null);
  if (error) failSuggestions(error.message);
  revalidatePath("/admin/suggestions");
  redirect("/admin/suggestions#rounds");
}

export async function setCategoryStatus(requestId: string, status: "pending" | "used" | "dismissed") {
  const { supabase } = await requireAdmin();
  const { error } = await supabase
    .from("category_requests")
    .update({ status, reviewed_at: status === "pending" ? null : new Date().toISOString() })
    .eq("id", requestId);
  if (error) failSuggestions(error.message);
  revalidatePath("/admin/suggestions");
  redirect("/admin/suggestions#categories");
}
