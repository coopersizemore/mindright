"use client";

import { useActionState } from "react";
import { signInWithGoogle, type LoginState } from "./actions";
import Link from "next/link";
import { SubmitButton } from "@/components/submit-button";

export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState<LoginState, FormData>(signInWithGoogle, { status: "idle" });

  return (
    <form action={action} className="stack">
      <input type="hidden" name="next" value={next} />
      {state.status === "error" && (
        <p className="form-error" role="alert">
          {state.message}
        </p>
      )}
      <SubmitButton pendingText="Opening Google…">Continue with Google</SubmitButton>
      <p className="muted small">
        By continuing, you agree to the <Link href="/terms">terms</Link> and{" "}
        <Link href="/privacy">privacy policy</Link>.
      </p>
    </form>
  );
}
