/** Custom SVG illustrations for Choose Mode cards — thick outlines, glossy fills. */

export function QuickMatchArt({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 200"
      width="100%"
      height="100%"
      aria-hidden
    >
      <defs>
        <linearGradient id="qmBody" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7AD4FF" />
          <stop offset="100%" stopColor="#0095FF" />
        </linearGradient>
        <linearGradient id="qmBadge" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="100%" stopColor="#FFB800" />
        </linearGradient>
        <filter id="qmSoft" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="6" stdDeviation="3" floodColor="#000" floodOpacity="0.28" />
        </filter>
      </defs>

      {/* ground shadow */}
      <ellipse cx="88" cy="178" rx="42" ry="10" fill="#000" opacity="0.22" />

      {/* motion swoosh lines */}
      <g stroke="#fff" strokeWidth="4" strokeLinecap="round" opacity="0.55">
        <path d="M18 78 Q38 70 52 78" fill="none" />
        <path d="M14 98 Q36 92 50 100" fill="none" />
        <path d="M22 118 Q40 112 54 120" fill="none" />
      </g>

      {/* stickman runner — thick limbs */}
      <g filter="url(#qmSoft)" stroke="#111" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        {/* back arm */}
        <path d="M78 78 L48 62" stroke="url(#qmBody)" strokeWidth="14" />
        <path d="M78 78 L48 62" fill="none" />
        {/* back leg */}
        <path d="M88 118 L58 158" stroke="url(#qmBody)" strokeWidth="14" />
        <path d="M88 118 L58 158" fill="none" />
        {/* front leg */}
        <path d="M88 118 L124 152" stroke="url(#qmBody)" strokeWidth="14" />
        <path d="M88 118 L124 152" fill="none" />
        {/* front arm */}
        <path d="M78 78 L118 96" stroke="url(#qmBody)" strokeWidth="14" />
        <path d="M78 78 L118 96" fill="none" />
        {/* torso */}
        <path d="M82 58 L88 118" stroke="url(#qmBody)" strokeWidth="16" />
        <path d="M82 58 L88 118" fill="none" />
        {/* head */}
        <circle cx="78" cy="42" r="22" fill="url(#qmBody)" />
        <circle cx="70" cy="34" r="6" fill="#fff" opacity="0.4" />
      </g>

      {/* stopwatch badge */}
      <g transform="translate(128, 108)" filter="url(#qmSoft)">
        <circle cx="28" cy="30" r="28" fill="url(#qmBadge)" stroke="#111" strokeWidth="3.5" />
        <circle cx="28" cy="32" r="16" fill="#fff" stroke="#111" strokeWidth="2.8" />
        <path d="M28 32 V20" stroke="#111" strokeWidth="3" strokeLinecap="round" />
        <path d="M28 32 L36 36" stroke="#111" strokeWidth="2.6" strokeLinecap="round" />
        <rect x="20" y="4" width="16" height="8" rx="2.5" fill="#FF8C00" stroke="#111" strokeWidth="2.2" />
        <path d="M28 4 V0" stroke="#111" strokeWidth="2.6" strokeLinecap="round" />
        {/* button nub */}
        <circle cx="40" cy="12" r="3.5" fill="#FF8C00" stroke="#111" strokeWidth="1.8" />
      </g>
    </svg>
  );
}

export function TournamentArt({ className = '' }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 200 200"
      width="100%"
      height="100%"
      aria-hidden
    >
      <defs>
        <linearGradient id="trGold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="55%" stopColor="#FFD200" />
          <stop offset="100%" stopColor="#FFB800" />
        </linearGradient>
        <linearGradient id="trLeaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="100%" stopColor="#E8A800" />
        </linearGradient>
        <filter id="trGlow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#FFD200" floodOpacity="0.45" />
        </filter>
      </defs>

      {/* soft aura */}
      <ellipse cx="100" cy="108" rx="78" ry="70" fill="#FFD200" opacity="0.18" />

      {/* left laurel */}
      <g fill="url(#trLeaf)" stroke="#111" strokeWidth="2.6" strokeLinejoin="round">
        <path d="M72 150 C42 130 34 92 52 62 C48 88 52 118 72 140 Z" />
        <ellipse cx="48" cy="78" rx="10" ry="16" transform="rotate(-28 48 78)" />
        <ellipse cx="42" cy="102" rx="10" ry="15" transform="rotate(-12 42 102)" />
        <ellipse cx="48" cy="124" rx="9" ry="14" transform="rotate(8 48 124)" />
        <ellipse cx="58" cy="140" rx="8" ry="12" transform="rotate(22 58 140)" />
      </g>

      {/* right laurel */}
      <g fill="url(#trLeaf)" stroke="#111" strokeWidth="2.6" strokeLinejoin="round">
        <path d="M128 150 C158 130 166 92 148 62 C152 88 148 118 128 140 Z" />
        <ellipse cx="152" cy="78" rx="10" ry="16" transform="rotate(28 152 78)" />
        <ellipse cx="158" cy="102" rx="10" ry="15" transform="rotate(12 158 102)" />
        <ellipse cx="152" cy="124" rx="9" ry="14" transform="rotate(-8 152 124)" />
        <ellipse cx="142" cy="140" rx="8" ry="12" transform="rotate(-22 142 140)" />
      </g>

      {/* trophy */}
      <g filter="url(#trGlow)">
        {/* handles */}
        <path
          d="M68 78 C52 78 50 108 68 112"
          fill="none"
          stroke="url(#trGold)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M68 78 C52 78 50 108 68 112"
          fill="none"
          stroke="#111"
          strokeWidth="2.8"
        />
        <path
          d="M132 78 C148 78 150 108 132 112"
          fill="none"
          stroke="url(#trGold)"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M132 78 C148 78 150 108 132 112"
          fill="none"
          stroke="#111"
          strokeWidth="2.8"
        />

        {/* cup */}
        <path
          d="M70 70 L76 120 Q100 136 124 120 L130 70 Z"
          fill="url(#trGold)"
          stroke="#111"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />
        {/* rim highlight */}
        <ellipse cx="100" cy="70" rx="30" ry="10" fill="#FFE86A" stroke="#111" strokeWidth="3" />
        <ellipse cx="100" cy="68" rx="18" ry="4" fill="#fff" opacity="0.35" />

        {/* stem + base */}
        <rect x="92" y="120" width="16" height="18" rx="3" fill="url(#trGold)" stroke="#111" strokeWidth="2.8" />
        <rect x="78" y="136" width="44" height="12" rx="5" fill="url(#trGold)" stroke="#111" strokeWidth="2.8" />
        <rect x="70" y="146" width="60" height="14" rx="6" fill="#FFB800" stroke="#111" strokeWidth="2.8" />

        {/* crown on cup */}
        <path
          d="M86 58 L90 42 L100 52 L110 38 L114 58 Z"
          fill="url(#trGold)"
          stroke="#111"
          strokeWidth="2.4"
          strokeLinejoin="round"
        />
        <circle cx="90" cy="42" r="3" fill="#FF8C00" stroke="#111" strokeWidth="1.4" />
        <circle cx="110" cy="38" r="3" fill="#FF8C00" stroke="#111" strokeWidth="1.4" />
        <circle cx="100" cy="52" r="2.5" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
      </g>
    </svg>
  );
}
