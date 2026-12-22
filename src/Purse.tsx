export type Mood = 'happy' | 'worried' | 'sleepy';

const INK = '#5a2c40';

/** The little coin purse. Decoration only: the words beside it always say the same thing. */
export function Purse({ mood, size = 104 }: { mood: Mood; size?: number }) {
  return (
    <svg className="purse" viewBox="0 0 120 112" width={size} height={(size * 112) / 120} aria-hidden="true">
      <ellipse cx="60" cy="106" rx="36" ry="4" fill={INK} opacity="0.1" />
      <path d="M44 98v6M76 98v6" stroke="var(--purse-dark)" strokeWidth="9" strokeLinecap="round" />
      <path
        d="M20 50C8 80 20 102 60 102s52-22 40-52C90 36 30 36 20 50Z"
        fill="var(--purse)"
      />
      <path d="M22 62c-4 16-1 26 7 32" stroke="#fff" strokeWidth="4" strokeLinecap="round" fill="none" opacity="0.45" />
      <path d="M21 51C34 33 86 33 99 51" stroke="#f4c04e" strokeWidth="8" strokeLinecap="round" fill="none" />
      <circle cx="54" cy="29" r="6.5" fill="#f4c04e" />
      <circle cx="66" cy="29" r="6.5" fill="#ffd77c" />
      <ellipse cx="37" cy="80" rx="6.5" ry="4" fill="#ee5f86" opacity="0.55" />
      <ellipse cx="83" cy="80" rx="6.5" ry="4" fill="#ee5f86" opacity="0.55" />
      {mood === 'sleepy' ? (
        <path d="M41 71q5 4 10 0M69 71q5 4 10 0" stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none" />
      ) : (
        <g fill={INK}>
          <circle cx="46" cy="70" r="4.6" />
          <circle cx="74" cy="70" r="4.6" />
          <circle cx="47.6" cy="68.4" r="1.6" fill="#fff" />
          <circle cx="75.6" cy="68.4" r="1.6" fill="#fff" />
        </g>
      )}
      <g stroke={INK} strokeWidth="3" strokeLinecap="round" fill="none">
        {mood === 'happy' && <path d="M53 77q7 8 14 0" />}
        {mood === 'worried' && <path d="M54 83q6-6 12 0M39 62l8-3M81 62l-8-3" />}
        {mood === 'sleepy' && <path d="M57 80h6" />}
      </g>
      {mood === 'happy' && (
        <path
          d="M103 26c-3-5-10-2-8 3 1 3 5 5 8 8 3-3 7-5 8-8 2-5-5-8-8-3Z"
          fill="#ee5f86"
        />
      )}
      {mood === 'sleepy' && (
        <path d="M92 26h9l-9 10h9M106 12h6l-6 7h6" stroke="#c98aa0" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      )}
      {mood === 'worried' && <path d="M97 58c4 5 5 9 1 10s-5-4-1-10Z" fill="#7cc4ee" />}
    </svg>
  );
}
