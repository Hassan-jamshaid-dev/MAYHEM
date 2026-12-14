import type { GameId } from '@mayhem/shared';

/** Rich mockup-faithful card artwork for each mini-game. */
export default function GameArt({ gameId }: { gameId: GameId }) {
  switch (gameId) {
    case 'prison_escape':
      return <PrisonEscapeArt />;
    case 'body_swap':
      return <BodySwapArt />;
    case 'hex_fall':
      return <HexFallArt />;
    case 'bumper_brawl':
      return <BumperArt />;
    case 'king_of_the_hill':
      return <KingOfTheHillArt />;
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

function PrisonEscapeArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id="peStone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5A5668" />
          <stop offset="100%" stopColor="#3A3548" />
        </linearGradient>
        <linearGradient id="peFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3E3C48" />
          <stop offset="100%" stopColor="#2A2834" />
        </linearGradient>
      </defs>
      <rect x="12" y="14" width="196" height="92" rx="14" fill="url(#peFloor)" stroke="#111" strokeWidth="3.5" />
      {/* stone walls */}
      <rect x="20" y="22" width="28" height="76" rx="4" fill="url(#peStone)" stroke="#111" strokeWidth="2" />
      <rect x="172" y="22" width="28" height="76" rx="4" fill="url(#peStone)" stroke="#111" strokeWidth="2" />
      <rect x="70" y="28" width="80" height="14" rx="3" fill="url(#peStone)" stroke="#111" strokeWidth="2" />
      {/* vault */}
      <rect x="92" y="50" width="36" height="40" rx="5" fill="#2A2E38" stroke="#111" strokeWidth="2.5" />
      <circle cx="110" cy="74" r="8" fill="#5A6270" stroke="#111" strokeWidth="1.8" />
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={100 + i * 10} cy="58" r="3" fill="#FFD200" stroke="#111" strokeWidth="1" />
      ))}
      {/* key glow */}
      <circle cx="58" cy="70" r="10" fill="#FFD200" opacity="0.35" />
      <circle cx="58" cy="70" r="5" fill="#FFD200" stroke="#111" strokeWidth="1.4" />
      {/* guard beam */}
      <polygon points="150,62 178,54 178,78" fill="#FF3B3B" opacity="0.35" />
      <Stick x={52} y={62} color="#FF8C00" scale={0.75} pose="run" />
      <Stick x={158} y={58} color="#1B3A6B" scale={0.75} pose="idle" />
      {/* guard cap hint */}
      <ellipse cx="158" cy="42" rx="9" ry="4" fill="#0D1F3A" />
    </svg>
  );
}

function BodySwapArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden>
      <defs>
        <linearGradient id="bsSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5EC8FF" />
          <stop offset="45%" stopColor="#6B5CFF" />
          <stop offset="100%" stopColor="#2A0B5C" />
        </linearGradient>
        <linearGradient id="bsFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5538A0" />
          <stop offset="100%" stopColor="#3F2488" />
        </linearGradient>
        <linearGradient id="bsArrow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="100%" stopColor="#FFB800" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="200" height="96" rx="16" fill="url(#bsSky)" stroke="#111" strokeWidth="3.5" />
      {/* cloud sea below */}
      <ellipse cx="60" cy="98" rx="36" ry="10" fill="#fff" opacity="0.35" />
      <ellipse cx="150" cy="100" rx="42" ry="11" fill="#fff" opacity="0.3" />
      {/* floating arena */}
      <ellipse cx="110" cy="92" rx="78" ry="10" fill="#1A0A40" opacity="0.35" />
      <rect x="32" y="46" width="156" height="46" rx="14" fill="url(#bsFloor)" stroke="#111" strokeWidth="3" />
      <rect x="32" y="46" width="156" height="46" rx="14" fill="none" stroke="#FFD200" strokeWidth="2" />
      {/* sparse rocks */}
      <ellipse cx="58" cy="68" rx="10" ry="6" fill="#7A6A98" stroke="#111" strokeWidth="1.4" />
      <ellipse cx="162" cy="72" rx="9" ry="5" fill="#7A6A98" stroke="#111" strokeWidth="1.4" />
      <Stick x={62} y={54} color="#FF3B3B" scale={0.95} pose="wave" />
      <Stick x={158} y={54} color="#0095FF" scale={0.95} pose="jump" />
      {/* headbands */}
      <path d="M52 44 H70" stroke="#8B1A1A" strokeWidth="3" strokeLinecap="round" />
      <path d="M148 42 H166" stroke="#004A9A" strokeWidth="3" strokeLinecap="round" />
      {/* swords */}
      <path d="M74 48 L92 28" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <path d="M74 48 L92 28" stroke="#EEF2FA" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M146 48 L128 28" stroke="#111" strokeWidth="5" strokeLinecap="round" />
      <path d="M146 48 L128 28" stroke="#EEF2FA" strokeWidth="2.4" strokeLinecap="round" />
      {/* swap VFX */}
      <circle cx="110" cy="58" r="12" fill="#FFE86A" opacity="0.45" stroke="#fff" strokeWidth="2" />
      <g transform="translate(110 58)">
        <circle cx="0" cy="0" r="15" fill="url(#bsArrow)" stroke="#111" strokeWidth="2.8" />
        <path
          d="M-8 -3 H7 M7 -3 L4 -6 M7 -3 L4 0 M8 5 H-7 M-7 5 L-4 2 M-7 5 L-4 8"
          stroke="#111"
          strokeWidth="2.4"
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
          <stop offset="0%" stopColor="#7ED6FF" />
          <stop offset="55%" stopColor="#5EC8FF" />
          <stop offset="100%" stopColor="#3AA4E8" />
        </linearGradient>
      </defs>
      <rect x="10" y="12" width="200" height="96" rx="16" fill="url(#hfSky)" stroke="#111" strokeWidth="3.5" />
      {/* fluffy clouds */}
      <ellipse cx="48" cy="32" rx="18" ry="9" fill="#fff" opacity="0.85" />
      <ellipse cx="62" cy="34" rx="12" ry="7" fill="#fff" opacity="0.85" />
      <ellipse cx="168" cy="28" rx="20" ry="10" fill="#fff" opacity="0.8" />
      {/* floating island */}
      <ellipse cx="175" cy="52" rx="22" ry="7" fill="#8B7355" />
      <ellipse cx="175" cy="48" rx="20" ry="6" fill="#3DDC78" />
      {/* purple pillar + gold rail hint */}
      <rect x="28" y="48" width="10" height="42" rx="3" fill="#6B3A9A" stroke="#111" strokeWidth="1.5" />
      <rect x="24" y="44" width="18" height="7" rx="2" fill="#FFD200" stroke="#111" strokeWidth="1.4" />
      {/* hexes */}
      <Hex x={78} y={78} size={20} fill="#8E2DE2" />
      <Hex x={108} y={58} size={24} fill="#FFD200" />
      <Hex x={138} y={78} size={20} fill="#00AEFF" />
      <Hex x={108} y={88} size={16} fill="#B24BFF" opacity={0.75} />
      {/* glowing crown */}
      <circle cx="110" cy="30" r="10" fill="#FFE86A" opacity="0.35" />
      <path d="M98 36 L102 26 L107 32 L110 22 L113 32 L118 26 L122 36 Z" fill="#FFD200" stroke="#111" strokeWidth="1.6" />
      <Stick x={108} y={40} color="#0095FF" scale={1} pose="jump" />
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

function KingOfTheHillArt() {
  return (
    <svg viewBox="0 0 220 120" width="100%" height="100%" aria-hidden className="overflow-visible">
      <defs>
        <linearGradient id="kothSky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7AD4FF" />
          <stop offset="100%" stopColor="#4AA8E8" />
        </linearGradient>
        <linearGradient id="kothStone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#A8A4B4" />
          <stop offset="100%" stopColor="#6A6578" />
        </linearGradient>
      </defs>
      <rect x="8" y="10" width="204" height="100" rx="14" fill="url(#kothSky)" stroke="#111" strokeWidth="3.5" />
      {/* clouds */}
      <ellipse cx="40" cy="88" rx="36" ry="12" fill="#fff" opacity="0.85" />
      <ellipse cx="180" cy="92" rx="40" ry="14" fill="#fff" opacity="0.8" />
      {/* distant island */}
      <ellipse cx="178" cy="38" rx="22" ry="7" fill="#7A7688" />
      <rect x="170" y="22" width="12" height="16" rx="2" fill="#8A8696" stroke="#111" strokeWidth="1" />
      <ellipse cx="168" cy="34" rx="6" ry="4" fill="#4A8A3A" />
      {/* octagon arena */}
      <polygon
        points="110,28 148,42 148,72 110,86 72,72 72,42"
        fill="url(#kothStone)"
        stroke="#111"
        strokeWidth="2.5"
      />
      <polygon
        points="110,34 140,46 140,68 110,80 80,68 80,46"
        fill="#9A96A6"
        opacity="0.7"
      />
      {/* hill + crown */}
      <circle cx="110" cy="57" r="16" fill="#6A6578" stroke="#111" strokeWidth="1.8" />
      <circle cx="110" cy="55" r="12" fill="#FFD200" opacity="0.35" />
      <circle cx="110" cy="55" r="9" fill="none" stroke="#FFD200" strokeWidth="2.5" />
      <path d="M102 58 L104 50 L107 55 L110 46 L113 55 L116 50 L118 58 Z" fill="#FFD200" stroke="#111" strokeWidth="1.2" />
      <rect x="102" y="57" width="16" height="3.5" rx="1" fill="#FFD200" stroke="#111" strokeWidth="1" />
      {/* banners */}
      <path d="M110 28 L110 22 L104 34 L110 30 L116 34 Z" fill="#FF3B3B" stroke="#111" strokeWidth="1" />
      {/* sticks */}
      <Stick x={88} y={48} color="#FF3B3B" scale={0.55} pose="run" />
      <Stick x={128} y={52} color="#0095FF" scale={0.55} pose="jump" />
      <Stick x={110} y={42} color="#FFD200" scale={0.5} pose="idle" />
      {/* torch glow */}
      <circle cx="78" cy="40" r="5" fill="#FF8C00" opacity="0.55" />
      <circle cx="142" cy="40" r="5" fill="#FF8C00" opacity="0.55" />
    </svg>
  );
}

export const GAME_CARD_COLORS: Record<
  GameId,
  { bg: string; bgDeep: string; accent: string; title: string }
> = {
  prison_escape: { bg: '#5A5668', bgDeep: '#3A3548', accent: '#FF8C00', title: 'Prison Escape' },
  body_swap: { bg: '#A855F7', bgDeep: '#7C1FD4', accent: '#FF8C00', title: 'Body Swap' },
  hex_fall: { bg: '#5EC8FF', bgDeep: '#3A7AD9', accent: '#FFD200', title: 'Hex Fall' },
  bumper_brawl: { bg: '#00B4E6', bgDeep: '#0088b0', accent: '#FF8C00', title: 'Bumper Brawl' },
  king_of_the_hill: { bg: '#6EC8FF', bgDeep: '#3A7AD9', accent: '#FFD200', title: 'King of the Hill' },
};

/** Mockup display order for Choose Game(s). */
export const GAME_DISPLAY_ORDER: GameId[] = [
  'prison_escape',
  'body_swap',
  'hex_fall',
  'bumper_brawl',
  'king_of_the_hill',
];
