"use client";

import { useActionState } from "react";
import { SubmitButton } from "@/components/submit-button";
import { QUIZ_SIZE } from "@/lib/quiz";
import { requestCategory, submitRound, type SuggestState } from "./actions";

export function CategoryForm() {
  const [state, action] = useActionState<SuggestState, FormData>(requestCategory, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="panel stack">
      <h2>Request a category</h2>
      <div className="field">
        <label htmlFor="category">Category</label>
        <input
          id="category"
          name="category"
          className="input"
          required
          minLength={2}
          maxLength={80}
          placeholder="e.g. 90s cartoons"
          defaultValue={v.category}
        />
      </div>
      <div className="field">
        <label htmlFor="category-note">Anything else? (optional)</label>
        <textarea id="category-note" name="note" className="textarea" maxLength={500} defaultValue={v.note} />
      </div>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <div>
        <SubmitButton pendingText="Sending…">Send request</SubmitButton>
      </div>
    </form>
  );
}

export function RoundForm() {
  const [state, action] = useActionState<SuggestState, FormData>(submitRound, {});
  const v = state.values ?? {};
  return (
    <form action={action} className="panel stack">
      <h2>Submit a whole round</h2>
      <p className="muted small">
        Write all {QUIZ_SIZE} questions. If it gets picked, it drops as a quiz with your name on it (you won&apos;t be able to play that one).
        Put each accepted answer on its own line, including spelling variants and nicknames.
      </p>
      <div className="field">
        <label htmlFor="round-title">Round title</label>
        <input
          id="round-title"
          name="title"
          className="input"
          required
          maxLength={120}
          placeholder="e.g. Famous bridges"
          defaultValue={v.title}
        />
      </div>
      {Array.from({ length: QUIZ_SIZE }, (_, i) => (
        <fieldset key={i} className="admin-q stack" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="label">
            <strong>Question {i + 1}</strong>
          </legend>
          <div className="field">
            <label htmlFor={`prompt_${i}`}>Question</label>
            <textarea
              id={`prompt_${i}`}
              name={`prompt_${i}`}
              className="textarea"
              required
              maxLength={1000}
              defaultValue={v[`prompt_${i}`]}
            />
          </div>
          <div className="field">
            <label htmlFor={`answers_${i}`}>Accepted answers</label>
            <textarea
              id={`answers_${i}`}
              name={`answers_${i}`}
              className="textarea"
              required
              defaultValue={v[`answers_${i}`]}
            />
            <span className="hint">One per line.</span>
          </div>
        </fieldset>
      ))}
      <div className="field">
        <label htmlFor="round-note">Note for the quizmaster (optional)</label>
        <textarea id="round-note" name="note" className="textarea" maxLength={500} defaultValue={v.note} />
      </div>
      {state.error && (
        <p className="form-error" role="alert">
          {state.error}
        </p>
      )}
      <div>
        <SubmitButton pendingText="Submitting…">Submit round</SubmitButton>
      </div>
    </form>
  );
}
