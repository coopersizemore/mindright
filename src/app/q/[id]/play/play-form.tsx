"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { submitQuiz, type SubmitState } from "../actions";
import { SubmitButton } from "@/components/submit-button";

type Q = { id: string; prompt: string; image: string | null };

function Clock({ startedAt }: { startedAt: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const t = setInterval(tick, 1000);
    return () => clearInterval(t);
  }, []);
  if (now == null) return <span className="clock">&nbsp;</span>;
  const s = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const mm = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, "0");
  return (
    <span className="clock" aria-label={`Time elapsed: ${mm} minutes ${ss} seconds`}>
      {mm}:{ss} elapsed
    </span>
  );
}

const BRIEF_KEY = "mindright:brief-collapsed";

// The quiz description, kept on the sheet while playing. Collapsible; the
// choice is remembered across quizzes.
function QuizBrief({ text }: { text: string }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    try {
      if (localStorage.getItem(BRIEF_KEY) === "1" && ref.current) ref.current.open = false;
    } catch {}
  }, []);
  return (
    <details
      ref={ref}
      className="quiz-brief"
      open
      onToggle={(e) => {
        try {
          localStorage.setItem(BRIEF_KEY, e.currentTarget.open ? "0" : "1");
        } catch {}
      }}
    >
      <summary>About this quiz</summary>
      <p>{text}</p>
    </details>
  );
}

export function PlayForm({
  quizId,
  attemptId,
  title,
  description,
  startedAt,
  questions,
}: {
  quizId: string;
  attemptId: string;
  title: string;
  description?: string | null;
  startedAt: string;
  questions: Q[];
}) {
  const storageKey = `mindright:${attemptId}`;
  const [state, action] = useActionState<SubmitState, FormData>(submitQuiz.bind(null, quizId), {});
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const loaded = useRef(false);

  // Restore draft answers if the page was refreshed mid-quiz.
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time restore from localStorage
      if (saved) setAnswers(JSON.parse(saved));
    } catch {}
    loaded.current = true;
  }, [storageKey]);

  useEffect(() => {
    if (!loaded.current) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify(answers));
    } catch {}
  }, [answers, storageKey]);

  const answered = questions.filter((q) => (answers[q.id] ?? "").trim() !== "").length;
  const remaining = questions.length - answered;

  return (
    <form
      action={action}
      className="sheet"
      onSubmit={(e) => {
        if (remaining > 0 && !window.confirm(`You've left ${remaining} blank. Submit anyway?`)) {
          e.preventDefault();
        }
      }}
    >
      <div className="sheet-head">
        <h1>{title}</h1>
        <Clock startedAt={startedAt} />
      </div>

      {description?.trim() && <QuizBrief text={description} />}

      <ol className="q-list">
        {questions.map((q, i) => (
          <li key={q.id} className="q-item">
            <span className="q-num" aria-hidden="true">
              {i + 1}
            </span>
            <label htmlFor={`a_${q.id}`} className="q-prompt" style={{ display: "block" }}>
              <span className="visually-hidden">Question {i + 1}: </span>
              {q.prompt}
            </label>
            {q.image && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={q.image} alt="" className="q-image" loading={i < 3 ? "eager" : "lazy"} />
            )}
            <input
              id={`a_${q.id}`}
              name={`a_${q.id}`}
              className="answer-input"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              maxLength={500}
              placeholder="your answer"
              value={answers[q.id] ?? ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
            />
          </li>
        ))}
      </ol>

      <div className="sheet-foot">
        <span className="muted small num">
          {answered} of {questions.length} answered
        </span>
        <SubmitButton pendingText="Marking…">Hand it in</SubmitButton>
      </div>
      {state.error && (
        <p className="form-error" role="alert" style={{ marginTop: "1rem" }}>
          {state.error}
        </p>
      )}
    </form>
  );
}
