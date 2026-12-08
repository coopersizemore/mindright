"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isUuid } from "@/lib/leagues";

export type LeagueFormState = { error?: string; name?: string };

function cleanName(fd: FormData) {
  return String(fd.get("name") ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

async function requirePlayer(next: string) {
  const session = await getSession();
  if (!session.user) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (!session.profile) redirect(`/welcome?next=${encodeURIComponent(next)}`);
  return { supabase: session.supabase, userId: session.user.id };
}

function back(leagueId: string, error: string): never {
  redirect(`/leagues/${leagueId}?error=${encodeURIComponent(error)}`);
}

export async function createLeague(_prev: LeagueFormState, formData: FormData): Promise<LeagueFormState> {
  const { supabase } = await requirePlayer("/leagues");
  const name = cleanName(formData);
  if (name.length < 2 || name.length > 40) return { error: "Use between 2 and 40 characters.", name };

  const { data, error } = await supabase.rpc("create_league", { p_name: name });
  if (error) return { error: error.message, name };

  revalidatePath("/leagues");
  redirect(`/leagues/${data}?created=1`);
}

export async function joinLeague(code: string) {
  const { supabase } = await requirePlayer(`/join/${code}`);
  const { data, error } = await supabase.rpc("join_league", { p_code: code });
  if (error) redirect(`/join/${code}?error=${encodeURIComponent(error.message)}`);

  revalidatePath("/leagues");
  redirect(`/leagues/${data}`);
}

export async function renameLeague(
  leagueId: string,
  _prev: LeagueFormState,
  formData: FormData,
): Promise<LeagueFormState> {
  const { supabase } = await requirePlayer(`/leagues/${leagueId}`);
  const name = cleanName(formData);
  if (!isUuid(leagueId)) return { error: "That league doesn't exist.", name };
  if (name.length < 2 || name.length > 40) return { error: "Use between 2 and 40 characters.", name };

  const { data, error } = await supabase.from("leagues").update({ name }).eq("id", leagueId).select("id");
  if (error) return { error: error.message, name };
  if (!data?.length) return { error: "Only the league's owner can rename it.", name };

  revalidatePath(`/leagues/${leagueId}`);
  revalidatePath("/leagues");
  return { name };
}

export async function removeMember(leagueId: string, userId: string) {
  const { supabase } = await requirePlayer(`/leagues/${leagueId}`);
  const { data, error } = await supabase
    .from("league_members")
    .update({ removed_at: new Date().toISOString() })
    .eq("league_id", leagueId)
    .eq("user_id", userId)
    .is("removed_at", null)
    .select("user_id");
  if (error) back(leagueId, error.message);
  if (!data?.length) back(leagueId, "Only the league's owner can remove players.");
  revalidatePath(`/leagues/${leagueId}`);
}

export async function letBackIn(leagueId: string, userId: string) {
  const { supabase } = await requirePlayer(`/leagues/${leagueId}`);
  const { data, error } = await supabase
    .from("league_members")
    .delete()
    .eq("league_id", leagueId)
    .eq("user_id", userId)
    .not("removed_at", "is", null)
    .select("user_id");
  if (error) back(leagueId, error.message);
  if (!data?.length) back(leagueId, "Only the league's owner can let players back in.");
  revalidatePath(`/leagues/${leagueId}`);
}

export async function leaveLeague(leagueId: string) {
  const { supabase, userId } = await requirePlayer(`/leagues/${leagueId}`);
  const { data, error } = await supabase
    .from("league_members")
    .delete()
    .eq("league_id", leagueId)
    .eq("user_id", userId)
    .select("user_id");
  if (error) back(leagueId, error.message);
  if (!data?.length) back(leagueId, "Owners can't leave their own league. Delete it instead.");
  revalidatePath("/leagues");
  redirect("/leagues?left=1");
}

export async function deleteLeague(leagueId: string) {
  const { supabase } = await requirePlayer(`/leagues/${leagueId}`);
  const { data, error } = await supabase.from("leagues").delete().eq("id", leagueId).select("id");
  if (error) back(leagueId, error.message);
  if (!data?.length) back(leagueId, "Only the league's owner can delete it.");
  revalidatePath("/leagues");
  redirect("/leagues?deleted=1");
}
