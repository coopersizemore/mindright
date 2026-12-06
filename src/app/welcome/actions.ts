"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getSession, safeNext } from "@/lib/session";

export type NameState = { error?: string; name?: string };

export async function saveDisplayName(_prev: NameState, formData: FormData): Promise<NameState> {
  const name = String(formData.get("display_name") ?? "").trim().replace(/\s+/g, " ");
  const next = safeNext(formData.get("next"));
  const { supabase, user, profile } = await getSession();

  if (!user) redirect("/login");
  if (name.length < 2 || name.length > 24) {
    return { error: "Use between 2 and 24 characters.", name };
  }

  const { error } = profile
    ? await supabase.from("profiles").update({ display_name: name }).eq("id", user.id)
    : await supabase.from("profiles").insert({ id: user.id, display_name: name });

  if (error) {
    if (error.code === "23505") return { error: "Someone already has that name. Try another.", name };
    return { error: `Couldn't save your name: ${error.message}`, name };
  }

  revalidatePath("/", "layout");
  redirect(next);
}
