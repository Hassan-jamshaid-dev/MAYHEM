import { useMemo, type CSSProperties } from 'react';

/** Yellow-forward square confetti matching the mockup celebratory particles. */
const COLORS = [
  '#FFD200',
  '#FFD200',
  '#FFD700',
  '#FFE86A',
  '#8C32FF',
  '#0095FF',
  '#2ED33C',
  '#FF3B3B',
  '#FF8C00',
];

export default function ConfettiRain({ count = 36 }: { count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: `${((i * 37 + 11) % 100)}%`,
        delay: `${(i % 14) * 0.28}s`,
        duration: `${5.5 + (i % 8) * 0.55}s`,
        color: COLORS[i % COLORS.length],
        rotate: (i * 47) % 360,
        // mostly small yellow squares as in mockup
        w: 7 + (i % 4),
        h: 7 + ((i + 2) % 4),
        drift: (i % 2 === 0 ? 1 : -1) * (8 + (i % 12)),
      })),
    [count]
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-[5] overflow-hidden" aria-hidden>
      {pieces.map((p) => (
        <span
          key={p.id}
          className="confetti-piece"
          style={
            {
              left: p.left,
              background: p.color,
              width: p.w,
              height: p.h,
              animationDelay: p.delay,
              animationDuration: p.duration,
              '--drift': `${p.drift}px`,
              transform: `rotate(${p.rotate}deg)`,
              boxShadow: '0 1px 0 rgba(0,0,0,0.15)',
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
