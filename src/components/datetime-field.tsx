"use client";

import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};

function toLocalInput(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * A datetime-local input in the admin's own time zone. Submits an ISO
 * timestamp in a hidden field, so the server never has to guess the zone.
 */
export function DateTimeField({
  name,
  label,
  defaultValue,
  hint,
}: {
  name: string;
  label: string;
  defaultValue: string | null;
  hint?: string;
}) {
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);
  const [local, setLocal] = useState<string | null>(null);
  const value = local ?? (isClient ? toLocalInput(defaultValue) : "");
  const iso = value ? new Date(value).toISOString() : "";

  return (
    <div className="field">
      <label htmlFor={`${name}-local`}>{label}</label>
      <div style={{ display: "flex", gap: "0.5rem" }}>
        <input
          id={`${name}-local`}
          type="datetime-local"
          className="input"
          value={value}
          onChange={(e) => setLocal(e.target.value)}
        />
        {value && (
          <button type="button" className="button secondary small-btn" onClick={() => setLocal("")}>
            Clear
          </button>
        )}
      </div>
      <input type="hidden" name={name} value={isClient ? iso : (defaultValue ?? "")} />
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}
