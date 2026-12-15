/** Premium SVG art for Fill-the-Lobby bots cards — thick outlines, glossy fills. */

const HUMAN_COLORS = ['#0095FF', '#FFD200', '#FF3B3B', '#2ECC71'];

function HumanFig({
  x,
  color,
  pose = 'idle',
}: {
  x: number;
  color: string;
  pose?: 'idle' | 'wave' | 'cheer';
}) {
  const armL =
    pose === 'wave' ? 'M0 8 L-18 -6' : pose === 'cheer' ? 'M0 8 L-14 -16' : 'M0 8 L-14 20';
  const armR =
    pose === 'wave' ? 'M0 8 L16 18' : pose === 'cheer' ? 'M0 8 L14 -16' : 'M0 8 L14 20';
  const legL = pose === 'cheer' ? 'M0 28 L-8 48' : 'M0 28 L-12 48';
  const legR = pose === 'cheer' ? 'M0 28 L16 44' : 'M0 28 L12 48';
  return (
    <g transform={`translate(${x} 72)`} filter="url(#botSoft)">
      <ellipse cx="0" cy="52" rx="16" ry="5" fill="#000" opacity="0.22" />
      <path d={armL} stroke={color} strokeWidth="12" strokeLinecap="round" fill="none" />
      <path d={armL} stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d={armR} stroke={color} strokeWidth="12" strokeLinecap="round" fill="none" />
      <path d={armR} stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d={legL} stroke={color} strokeWidth="12" strokeLinecap="round" fill="none" />
      <path d={legL} stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d={legR} stroke={color} strokeWidth="12" strokeLinecap="round" fill="none" />
      <path d={legR} stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
      <path d="M0 -4 L0 28" stroke={color} strokeWidth="14" strokeLinecap="round" fill="none" />
      <path d="M0 -4 L0 28" stroke="#111" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="0" cy="-18" r="16" fill={color} stroke="#111" strokeWidth="3.2" />
      <circle cx="-5" cy="-24" r="4.5" fill="#fff" opacity="0.4" />
    </g>
  );
}

function RobotFig({ x, color }: { x: number; color: string }) {
  return (
    <g transform={`translate(${x} 68)`} filter="url(#botSoft)">
      <ellipse cx="0" cy="56" rx="15" ry="5" fill="#000" opacity="0.22" />
      {/* antenna */}
      <line x1="0" y1="-42" x2="0" y2="-52" stroke="#111" strokeWidth="3" strokeLinecap="round" />
      <circle cx="0" cy="-56" r="5.5" fill="#2ED33C" stroke="#111" strokeWidth="2.4" />
      <circle cx="0" cy="-58" r="2" fill="#fff" opacity="0.55" />
      {/* head */}
      <rect
        x="-18"
        y="-40"
        width="36"
        height="30"
        rx="9"
        fill={color}
        stroke="#111"
        strokeWidth="3.2"
      />
      <rect x="-14" y="-36" width="28" height="10" rx="4" fill="#fff" opacity="0.28" />
      <circle cx="-7" cy="-26" r="3.8" fill="#111" />
      <circle cx="7" cy="-26" r="3.8" fill="#111" />
      <circle cx="-5.5" cy="-27.5" r="1.2" fill="#fff" />
      <circle cx="8.5" cy="-27.5" r="1.2" fill="#fff" />
      <path d="M-7 -18 H7" stroke="#111" strokeWidth="2.6" strokeLinecap="round" />
      {/* body + limbs */}
      <rect
        x="-14"
        y="-6"
        width="28"
        height="26"
        rx="6"
        fill={color}
        stroke="#111"
        strokeWidth="3"
      />
      <rect x="-10" y="0" width="20" height="8" rx="3" fill="#111" opacity="0.2" />
      <path d="M-14 4 L-26 18" stroke={color} strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M-14 4 L-26 18" stroke="#111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M14 4 L26 18" stroke={color} strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M14 4 L26 18" stroke="#111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M-6 20 L-12 46" stroke={color} strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M-6 20 L-12 46" stroke="#111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
      <path d="M6 20 L12 46" stroke={color} strokeWidth="11" strokeLinecap="round" fill="none" />
      <path d="M6 20 L12 46" stroke="#111" strokeWidth="2.8" strokeLinecap="round" fill="none" />
    </g>
  );
}

export function WithBotsArt({
  humans,
  className = '',
}: {
  humans: number;
  className?: string;
}) {
  const h = Math.min(4, Math.max(1, humans));
  const bots = Math.max(0, 4 - h);
  const slots: Array<{ kind: 'human' | 'bot'; color: string; pose?: 'idle' | 'wave' | 'cheer' }> =
    [];
  for (let i = 0; i < h; i++) {
    slots.push({
      kind: 'human',
      color: HUMAN_COLORS[i % HUMAN_COLORS.length],
      pose: i === 0 ? 'cheer' : i === 1 ? 'wave' : 'idle',
    });
  }
  const botColors = ['#FF3B3B', '#8E2DE2', '#FF8C00', '#2ECC71'];
  for (let i = 0; i < bots; i++) {
    slots.push({ kind: 'bot', color: botColors[i % botColors.length] });
  }

  const xs =
    slots.length === 4
      ? [34, 78, 122, 166]
      : slots.length === 3
        ? [48, 100, 152]
        : slots.length === 2
          ? [70, 130]
          : [100];

  return (
    <svg className={className} viewBox="0 0 200 140" width="100%" height="100%" aria-hidden>
      <defs>
        <filter id="botSoft" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="2.5" floodColor="#000" floodOpacity="0.28" />
        </filter>
      </defs>
      {/* motion ticks */}
      <g stroke="#fff" strokeWidth="3.2" strokeLinecap="round" opacity="0.55">
        <path d="M12 48 L22 54" fill="none" />
        <path d="M10 68 L24 72" fill="none" />
        <path d="M14 88 L22 92" fill="none" />
      </g>
      {slots.map((s, i) =>
        s.kind === 'human' ? (
          <HumanFig key={i} x={xs[i]} color={s.color} pose={s.pose} />
        ) : (
          <RobotFig key={i} x={xs[i]} color={s.color} />
        )
      )}
      {/* 4 PLAYERS chip drawn by parent when featured */}
    </svg>
  );
}

export function HumansOnlyArt({
  humans,
  className = '',
}: {
  humans: number;
  className?: string;
}) {
  const h = Math.min(4, Math.max(1, humans));
  const xs =
    h === 4 ? [34, 78, 122, 166] : h === 3 ? [48, 100, 152] : h === 2 ? [70, 130] : [100];
  const poses: Array<'idle' | 'wave' | 'cheer'> = ['cheer', 'wave', 'idle', 'wave'];

  return (
    <svg className={className} viewBox="0 0 200 140" width="100%" height="100%" aria-hidden>
      <defs>
        <filter id="botSoft" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="4" stdDeviation="2.5" floodColor="#000" floodOpacity="0.28" />
        </filter>
      </defs>
      {Array.from({ length: h }, (_, i) => (
        <HumanFig
          key={i}
          x={xs[i]}
          color={HUMAN_COLORS[i % HUMAN_COLORS.length]}
          pose={poses[i]}
        />
      ))}
    </svg>
  );
}
