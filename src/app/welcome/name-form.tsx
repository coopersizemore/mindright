"use client";

import { useActionState } from "react";
import { saveDisplayName, type NameState } from "./actions";
import { SubmitButton } from "@/components/submit-button";

export function NameForm({ next, current }: { next: string; current?: string }) {
  const [state, action] = useActionState<NameState, FormData>(saveDisplayName, {});
  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="display_name">Display name</label>
        <input
          id="display_name"
          name="display_name"
          className="input"
          required
          minLength={2}
          maxLength={24}
          autoComplete="nickname"
          defaultValue={state.name ?? current}
        />
        <span className="hint">Shown on leaderboards. 2–24 characters.</span>
      </div>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton pendingText="Saving…">{current ? "Save name" : "Continue"}</SubmitButton>
    </form>
  );
}
