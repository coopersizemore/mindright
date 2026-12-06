"use client";

import { useEffect } from "react";

/** The draft answers saved during play are no longer needed once submitted. */
export function ClearDraft({ attemptId }: { attemptId: string }) {
  useEffect(() => {
    try {
      localStorage.removeItem(`mindright:${attemptId}`);
    } catch {}
  }, [attemptId]);
  return null;
}
