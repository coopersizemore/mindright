/**
 * Quizzes drop on Monday, Wednesday, and Friday at midnight Eastern, one per
 * day. The database enforces this too (see the schedule migration), so keep
 * these in step with mindright_private.set_quiz_opens_at().
 */
export const DROP_TIME_ZONE = "America/New_York";
export const DROP_WEEKDAYS = [1, 3, 5]; // Date.getUTCDay(): Mon, Wed, Fri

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

export function isDropDay(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && DROP_WEEKDAYS.includes(parse(date).getUTCDay());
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

/** "Monday, Dec 7" (or "Mon, Dec 7" when short). */
export function formatDropDay(date: string, short = false) {
  return parse(date).toLocaleDateString("en-US", {
    timeZone: "UTC",
    weekday: short ? "short" : "long",
    month: "short",
    day: "numeric",
  });
}
