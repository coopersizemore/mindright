"use client";

import { useActionState, useState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { createLeague, renameLeague, type LeagueFormState } from "./actions";

export function CreateLeagueForm() {
  const [state, action] = useActionState<LeagueFormState, FormData>(createLeague, {});
  return (
    <form action={action} className="panel stack">
      <h2>Start a league</h2>
      <div className="field">
        <label htmlFor="league-name">League name</label>
        <input
          id="league-name"
          name="name"
          className="input"
          required
          minLength={2}
          maxLength={40}
          placeholder="e.g. Thursday night regulars"
          defaultValue={state.name}
        />
        <span className="hint">You can rename it later. You&apos;ll get a link to invite friends.</span>
      </div>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <SubmitButton pendingText="Creating…">Create league</SubmitButton>
    </form>
  );
}

export function RenameLeagueForm({ leagueId, current }: { leagueId: string; current: string }) {
  const [state, action] = useActionState<LeagueFormState, FormData>(renameLeague.bind(null, leagueId), {});
  return (
    <form action={action} className="stack">
      <div className="field">
        <label htmlFor="rename">League name</label>
        <div className="inline-field">
          <input
            id="rename"
            name="name"
            className="input"
            required
            minLength={2}
            maxLength={40}
            defaultValue={state.name ?? current}
          />
          <SubmitButton className="button small-btn" pendingText="Saving…">
            Rename
          </SubmitButton>
        </div>
      </div>
      {state.error ? (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      ) : (
        state.name && (
          <p className="small" role="status">
            Renamed.
          </p>
        )
      )}
    </form>
  );
}

export function CopyInvite({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="inline-field">
      <input
        className="input invite-url"
        readOnly
        value={url}
        aria-label="Invite link"
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        type="button"
        className="button small-btn"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            // Clipboard blocked: the field is selectable, so people can copy by hand.
          }
        }}
      >
        {copied ? "Copied" : "Copy link"}
      </button>
    </div>
  );
}

/** A submit button that asks first. */
export function ConfirmButton({
  message,
  className = "button danger small-btn",
  children,
}: {
  message: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <SubmitButton
      className={className}
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </SubmitButton>
  );
}
