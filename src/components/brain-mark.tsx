/** The Mindright brain in a headband. Same drawing as src/app/icon.svg. */
export function BrainMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <path
          id="mr-brain"
          d="M17 50C9 50 4 43 8 36 4 30 8 22 15 22 16 14 25 11 30 15 34 9 44 10 46 16 53 15 59 21 57 28 62 33 60 42 53 44 52 50 45 53 39 50 35 54 27 54 24 50Z"
        />
        <clipPath id="mr-brain-clip">
          <use href="#mr-brain" />
        </clipPath>
      </defs>
      <use href="#mr-brain" fill="#ff7eb6" />
      <g clipPath="url(#mr-brain-clip)" fill="none" stroke="#3a1424" strokeWidth="2.5" strokeLinecap="round">
        <path d="M30 15c-2 3 1 6-1 9M42 18c3 1 4 4 2 6M18 25c3 0 5 2 5 4" />
        <path d="M14 44c4-1 6 1 8-1M31 44c0 4 4 5 7 4M46 38c3 1 4 4 3 7" />
        <path d="M2 30C20 24 44 22 62 26V36C44 32 20 34 2 40Z" fill="#ff4d2e" stroke="none" />
        <path d="M2 30C20 24 44 22 62 26M2 40C20 34 44 32 62 36" />
      </g>
      <use href="#mr-brain" fill="none" stroke="#3a1424" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="31" cy="30.5" r="3.2" fill="#fff" />
    </svg>
  );
}
