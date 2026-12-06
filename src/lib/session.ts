import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Profile = { id: string; display_name: string };

/** Verified session for this request. Uses getClaims(), which validates the JWT. */
export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  if (!claims?.sub) {
    return { supabase, user: null, profile: null as Profile | null, isAdmin: false };
  }

  const [{ data: profile }, { data: admin }] = await Promise.all([
    supabase.from("profiles").select("id, display_name").eq("id", claims.sub).maybeSingle(),
    supabase.from("admins").select("user_id").eq("user_id", claims.sub).maybeSingle(),
  ]);

  return {
    supabase,
    user: { id: claims.sub, email: (claims.email as string | undefined) ?? "" },
    profile: (profile as Profile | null) ?? null,
    isAdmin: Boolean(admin),
  };
});

export async function requireAdmin() {
  const session = await getSession();
  if (!session.user) redirect("/login?next=/admin");
  if (!session.isAdmin) notFound();
  return session;
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown, fallback = "/") {
  return typeof next === "string" && next.startsWith("/") && !next.startsWith("//")
    ? next
    : fallback;
}
