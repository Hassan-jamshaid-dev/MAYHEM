import type { GameId } from '@mayhem/shared';

/** Rich mockup-faithful card artwork for each mini-game. */
export default function GameArt({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    case 'hideout':
      return <HideoutArt />;
    case 'body_swap':
      return <BodySwapArt />;
    case 'hex_fall':
      return <HexFallArt />;
    case 'bumper_brawl':
      return <BumperArt />;
    default:
      return null;
  }
}

function Stick({
  x,
  y,
  color,
  scale = 1,
  pose = 'run',
}: {
  x: number;
  y: number;
  color: string;
  scale?: number;
  pose?: 'run' | 'jump' | 'idle' | 'wave';
}) {
  const limbs =
    pose === 'jump'
      ? { aL: 'M0 8 L-14 2', aR: 'M0 8 L14 2', lL: 'M0 22 L-10 34', lR: 'M0 22 L10 34' }
      : pose === 'wave'
        ? { aL: 'M0 10 L-12 22', aR: 'M0 10 L12 -4', lL: 'M0 24 L-8 38', lR: 'M0 24 L10 36' }
        : pose === 'idle'
          ? { aL: 'M0 10 L-10 20', aR: 'M0 10 L10 20', lL: 'M0 24 L-7 38', lR: 'M0 24 L7 38' }
          : { aL: 'M0 10 L-14 0', aR: 'M0 10 L12 18', lL: 'M0 24 L-12 38', lR: 'M0 24 L10 36' };

  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`} stroke="#111" strokeWidth="2.2" strokeLinecap="round">
      <ellipse cx="0" cy="40" rx="10" ry="3" fill="#000" opacity="0.2" stroke="none" />
      <path d={limbs.aL} stroke={color} strokeWidth="7" />
      <path d={limbs.aR} stroke={color} strokeWidth="7" />
      <path d={limbs.lL} stroke={color} strokeWidth="7" />
      <path d={limbs.lR} stroke={color} strokeWidth="7" />
      <path d="M0 4 L0 24" stroke={color} strokeWidth="8" />
      <circle cx="0" cy="-8" r="9" fill={color} />
      <circle cx="-3" cy="-11" r="2.4" fill="#fff" opacity="0.4" stroke="none" />
      {/* outline pass */}
      <path d={limbs.aL} fill="none" />
      <path d={limbs.aR} fill="none" />
      <path d={limbs.lL} fill="none" />
      <path d={limbs.lR} fill="none" />
      <path d="M0 4 L0 24" fill="none" />
    </g>
  );
}

function HideoutArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id="hzFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#4AE87A" />
          <stop offset="100%" stopColor="#1FAE52" />
        </linearGradient>
        <linearGradient id="hzWall" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5B7CFF" />
          <stop offset="100%" stopColor="#2A3FBF" />
        </linearGradient>
      </defs>
      {/* maze floor */}
      <rect x="12" y="14" width="196" height="92" rx="14" fill="url(#hzFloor)" stroke="#111" strokeWidth="3.5" />
      {/* walls */}
      {[
        [28, 28, 48, 18],
        [88, 28, 22, 52],
        [124, 28, 60, 18],
        [28, 58, 22, 34],
        [148, 58, 22, 34],
        [64, 78, 70, 16],
      ].map(([x, y, w, h], i) => (
        <rect
          key={i}
          x={x}
          y={y}
          width={w}
          height={h}
          rx="6"
          fill="url(#hzWall)"
          stroke="#111"
          strokeWidth="2.6"
        />
      ))}
      {/* glossy tops on walls */}
      <rect x="30" y="30" width="44" height="5" rx="2" fill="#fff" opacity="0.28" />
      <rect x="126" y="30" width="56" height="5" rx="2" fill="#fff" opacity="0.28" />
      <Stick x={70} y={48} color="#FF3B3B" scale={0.85} pose="run" />
      <Stick x={160} y={72} color="#0095FF" scale={0.85} pose="idle" />
    </svg>
  );
}

function BodySwapArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id="bsBg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#D46BFF" />
          <stop offset="100%" stopColor="#8E2DE2" />
        </linearGradient>
        <linearGradient id="bsArrow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="100%" stopColor="#FFB800" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="200" height="96" rx="16" fill="url(#bsBg)" stroke="#111" strokeWidth="3.5" />
      <ellipse cx="110" cy="92" rx="70" ry="10" fill="#000" opacity="0.15" />
      <Stick x={58} y={52} color="#FF3B3B" scale={1.05} pose="wave" />
      <Stick x={162} y={52} color="#0095FF" scale={1.05} pose="jump" />
      {/* swap arrows badge */}
      <g transform="translate(110 52)">
        <circle cx="0" cy="0" r="22" fill="url(#bsArrow)" stroke="#111" strokeWidth="3" />
        <path
          d="M-10 -4 H8 M8 -4 L4 -8 M8 -4 L4 0 M10 6 H-8 M-8 6 L-4 2 M-8 6 L-4 10"
          stroke="#111"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </g>
    </svg>
  );
}

function HexFallArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id="hfSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFC14A" />
          <stop offset="100%" stopColor="#FF8C00" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="200" height="96" rx="16" fill="url(#hfSky)" stroke="#111" strokeWidth="3.5" />
      {/* hexes */}
      <Hex x={70} y={78} size={22} fill="#8E2DE2" />
      <Hex x={100} y={62} size={24} fill="#FFD200" />
      <Hex x={132} y={78} size={22} fill="#0095FF" />
      <Hex x={100} y={90} size={18} fill="#B24BFF" opacity={0.7} />
      <Stick x={100} y={42} color="#2ED33C" scale={1} pose="jump" />
    </svg>
  );
}

function Hex({
  x,
  y,
  size,
  fill,
  opacity = 1,
}: {
  x: number;
  y: number;
  size: number;
  fill: string;
  opacity?: number;
}) {
  const pts = Array.from({ length: 6 }, (_, i) => {
    const a = ((Math.PI / 180) * (60 * i - 30));
    return `${x + size * Math.cos(a)},${y + size * Math.sin(a)}`;
  }).join(' ');
  return (
    <g opacity={opacity}>
      <polygon points={pts} fill="#111" transform={`translate(0 4)`} opacity="0.35" />
      <polygon points={pts} fill={fill} stroke="#111" strokeWidth="2.6" />
      <ellipse cx={x - size * 0.15} cy={y - size * 0.25} rx={size * 0.35} ry={size * 0.18} fill="#fff" opacity="0.35" />
    </g>
  );
}

function BumperArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id="bbWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EC8FF" />
          <stop offset="100%" stopColor="#0084FF" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="200" height="96" rx="16" fill="url(#bbWater)" stroke="#111" strokeWidth="3.5" />
      {/* waves */}
      <path d="M20 88 Q50 78 80 88 T140 88 T200 88" fill="none" stroke="#fff" strokeWidth="3" opacity="0.35" />
      <path d="M24 98 Q54 90 84 98 T148 98" fill="none" stroke="#fff" strokeWidth="2.5" opacity="0.25" />
      <BumperCar x={70} y={62} color="#FF3B3B" />
      <BumperCar x={150} y={68} color="#0095FF" />
    </svg>
  );
}

function BumperCar({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cx="0" cy="22" rx="28" ry="6" fill="#000" opacity="0.2" />
      <rect x="-30" y="-4" width="60" height="28" rx="12" fill={color} stroke="#111" strokeWidth="3" />
      <rect x="-16" y="0" width="32" height="12" rx="5" fill="#fff" opacity="0.4" stroke="#111" strokeWidth="2" />
      <circle cx="-22" cy="24" r="6" fill="#FFD200" stroke="#111" strokeWidth="2.2" />
      <circle cx="22" cy="24" r="6" fill="#FFD200" stroke="#111" strokeWidth="2.2" />
      <Stick x={0} y={-18} color={color} scale={0.7} pose="idle" />
    </g>
  );
}

export const GAME_CARD_COLORS: Record<
  GameId,
  { bg: string; bgDeep: string; accent: string; title: string }
> = {
  hideout: { bg: '#2ECC71', bgDeep: '#1a9c4a', accent: '#FF8C00', title: 'Hideout' },
  body_swap: { bg: '#A855F7', bgDeep: '#7C1FD4', accent: '#FF8C00', title: 'Body Swap' },
  hex_fall: { bg: '#FF9F1A', bgDeep: '#E07800', accent: '#FF8C00', title: 'Hex Fall' },
  bumper_brawl: { bg: '#00B4E6', bgDeep: '#0088b0', accent: '#FF8C00', title: 'Bumper Brawl' },
};

/** Mockup display order for Choose Game(s). */
export const GAME_DISPLAY_ORDER: GameId[] = ['hideout', 'body_swap', 'hex_fall', 'bumper_brawl'];
