import { formatDuration } from "@/lib/quiz";

export type BoardRow = {
  user_id: string;
  display_name: string;
  rank: number;
  /** A number, or preformatted text such as "4.20". */
  score: number | string;
  duration_ms: number;
  detail?: string;
};

export function Leaderboard({
  rows,
  caption,
  currentUserId,
  scoreLabel = "Score",
  timeLabel = "Time",
  outOf,
  empty,
  children,
}: {
  rows: BoardRow[];
  caption: string;
  currentUserId?: string | null;
  scoreLabel?: string;
  timeLabel?: string;
  outOf?: number;
  empty: string;
  /** Notes written under the board. */
  children?: React.ReactNode;
}) {
  if (rows.length === 0) {
    return (
      <section className="whiteboard">
        <h2 className="board-caption">{caption}</h2>
        <p className="board-empty">{empty}</p>
        {children}
      </section>
    );
  }

  return (
    <section className="whiteboard">
      <table className="board">
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Player</th>
            <th scope="col" className="right-col">
              {scoreLabel}
            </th>
            <th scope="col" className="right-col">
              {timeLabel}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr
              key={r.user_id}
              className={
                [r.user_id === currentUserId ? "me" : "", r.rank === 1 ? "top" : ""]
                  .join(" ")
                  .trim() || undefined
              }
            >
              <td className="rank">{r.rank}</td>
              <td>
                {r.display_name}
                {r.detail && <span className="muted small"> {r.detail}</span>}
              </td>
              <td className="right-col">
                <strong>{r.score}</strong>
                {outOf != null && <span className="muted">/{outOf}</span>}
              </td>
              <td className="right-col muted">{formatDuration(r.duration_ms)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {children}
    </section>
  );
}
