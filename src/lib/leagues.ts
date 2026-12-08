import type { BoardRow } from "@/components/leaderboard";

export type League = {
  id: string;
  name: string;
  owner_id: string;
  invite_code: string;
  created_at: string;
};

export const LEAGUE_MAX_MEMBERS = 50;

/**
 * League standings come from the global leaderboard views filtered to the
 * league's members, so `rank` is still the global rank. Re-rank within the
 * league: players tied globally stay tied, and everyone else moves up past
 * the non-members.
 */
export function rankWithin(rows: BoardRow[]): BoardRow[] {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank);
  let prevGlobal = -1;
  let prevLocal = 0;
  return sorted.map((r, i) => {
    const rank = r.rank === prevGlobal ? prevLocal : i + 1;
    prevGlobal = r.rank;
    prevLocal = rank;
    return { ...r, rank };
  });
}

export function inviteUrl(code: string) {
  const base = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}/join/${code}`;
}

export function isUuid(id: string) {
  return /^[0-9a-f-]{36}$/i.test(id);
}
