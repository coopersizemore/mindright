/**
 * A quiz drops every day at midnight Eastern, one per day. The database
 * enforces this too (see the schedule migrations), so keep these in step with
 * mindright_private.set_quiz_opens_at() and mindright.weekly_leaderboard.
 */
export const DROP_TIME_ZONE = "America/New_York";

/** "YYYY-MM-DD" for today in the drop time zone. */
export function todayInDropZone(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DROP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parse(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

export function addDays(date: string, days: number) {
  const d = parse(date);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Any real calendar date: quizzes drop every day. */
export function isDropDay(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && parse(date).toISOString().slice(0, 10) === date;
}

/** The next `count` drop days, starting from `from` (inclusive). */
export function dropDaysFrom(from: string, count: number) {
  const out: string[] = [];
  for (let d = from; out.length < count; d = addDays(d, 1)) {
    if (isDropDay(d)) out.push(d);
  }
  return out;
}

/**
 * The next drop still to come. Drops happen at midnight, so today's slot
 * (if today is a drop day) has already gone out.
 */
export function nextDropDay(now = new Date()) {
  return dropDaysFrom(addDays(todayInDropZone(now), 1), 1)[0];
}

/**
 * The Monday that starts the week containing `date` ("YYYY-MM-DD"). Weeks run
 * Monday to Sunday, matching Postgres date_trunc('week', ...).
 */
export function weekStart(date: string) {
  const dow = parse(date).getUTCDay(); // 0 = Sunday
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

/** "Dec 7 – Dec 13" for the week starting `monday`. */
export function formatWeek(monday: string) {
  const fmt = (d: string) =>
    parse(d).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric" });
  return `${fmt(monday)} – ${fmt(addDays(monday, 6))}`;
}

/** "Monday, Dec 7" (or "Mon, Dec 7" when short). */
export function formatDropDay(date: string, short = false) {
  return parse(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: short ? "short" : "long",
    month: "short",
    day: "numeric",
  });
}
