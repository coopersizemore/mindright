"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Renders a timestamp in the viewer's own time zone (the server only knows UTC). */
export function LocalTime({ iso, withTime = true }: { iso: string; withTime?: boolean }) {
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);
  const date = new Date(iso);
  const options: Intl.DateTimeFormatOptions = withTime
    ? { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }
    : { month: "short", day: "numeric", year: "numeric" };
  return (
    <time dateTime={iso}>
      {isClient
        ? date.toLocaleString(undefined, options)
        : date.toLocaleString("en-US", { ...options, timeZone: "UTC", timeZoneName: "short" })}
    </time>
  );
}
