/** Chunky white multi-player silhouettes for the Number of Players grid. */

export default function PlayerSilhouettes({ count }: { count: number }) {
  const n = Math.min(4, Math.max(1, count));
  const layouts: Record<number, { x: number; y: number; s: number }[]> = {
    1: [{ x: 40, y: 28, s: 1 }],
    2: [
      { x: 26, y: 30, s: 0.92 },
      { x: 54, y: 30, s: 0.92 },
    ],
    3: [
      { x: 22, y: 34, s: 0.82 },
      { x: 40, y: 26, s: 0.9 },
      { x: 58, y: 34, s: 0.82 },
    ],
    4: [
      { x: 20, y: 36, s: 0.72 },
      { x: 36, y: 28, s: 0.78 },
      { x: 52, y: 28, s: 0.78 },
      { x: 66, y: 36, s: 0.72 },
    ],
  };

  return (
    <svg width="88" height="64" viewBox="0 0 80 58" className="overflow-visible" aria-hidden>
      {layouts[n].map((p, i) => (
        <g key={i} transform={`translate(${p.x}, ${p.y}) scale(${p.s})`}>
          <ellipse cx="0" cy="26" rx="11" ry="3.2" fill="#000" opacity="0.18" />
          <circle cx="0" cy="-10" r="9.5" fill="#fff" stroke="#111" strokeWidth="2.4" />
          <path
            d="M-12 22 C-11 8 -6 2 0 2 S11 8 12 22"
            fill="#fff"
            stroke="#111"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
        </g>
      ))}
    </svg>
  );
}
