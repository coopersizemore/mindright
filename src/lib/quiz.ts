export type Quiz = {
  id: string;
  title: string;
  description: string;
  published: boolean;
  opens_at: string | null;
  closes_at: string | null;
  drop_date: string | null;
  /** Set when the quiz came from a player's round. That player can't play it. */
  author_id: string | null;
  question_count: number;
  created_at: string;
};

/** Every quiz has exactly this many questions (enforced in the database). */
export const QUIZ_SIZE = 5;

export type QuizStatus = "draft" | "upcoming" | "open" | "closed";

export function quizStatus(q: Pick<Quiz, "published" | "opens_at" | "closes_at">, now = Date.now()): QuizStatus {
  if (!q.published) return "draft";
  if (q.opens_at && new Date(q.opens_at).getTime() > now) return "upcoming";
  if (q.closes_at && new Date(q.closes_at).getTime() <= now) return "closed";
  return "open";
}

export function formatDuration(ms: number | null | undefined) {
  if (ms == null) return "";
  const totalSeconds = ms / 1000;
  if (totalSeconds < 60) return `${totalSeconds.toFixed(1)}s`;
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = Math.floor(totalSeconds % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${String(s).padStart(2, "0")}s`;
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function imageUrl(path: string | null | undefined) {
  if (!path) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${QUESTION_IMAGE_BUCKET}/${path}`;
}

export const QUESTION_IMAGE_BUCKET = "mindright-question-images";
