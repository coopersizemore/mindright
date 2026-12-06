"use client";

import { useActionState } from "react";
import { sendMagicLink, type LoginState } from "./actions";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState<LoginState, FormData>(sendMagicLink, { status: "idle" });

  if (state.status === "sent") {
    return (
      <div className="notice stack" role="status">
        <p>
          <strong>Check your email.</strong> We sent a sign-in link to {state.email}.
        </p>
        <p className="muted small">
          Open it in this browser. The link expires in an hour.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="stack" noValidate>
      <input type="hidden" name="next" value={next} />
      <div className="field">
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          className="input"
          defaultValue={state.email}
          placeholder="you@example.com"
        />
        <span className="hint">We&apos;ll email you a link. No password needed.</span>
      </div>
      {state.status === "error" && (
        <p className="form-error" role="alert">
          {state.message}
        </p>
      )}
      <SubmitButton pendingText="Sending…">Email me a sign-in link</SubmitButton>
    </form>
  );
}
