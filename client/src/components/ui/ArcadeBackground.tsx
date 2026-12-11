/**
 * Shared Fall Guys–style sky + whimsical castle arena backdrop.
 * Used across Home and all menu screens for visual continuity.
 */
export default function ArcadeBackground({
  intensity = 'full',
}: {
  intensity?: 'full' | 'soft';
}) {
  const blur = intensity === 'full' ? 'blur-[2px]' : 'blur-[5px]';
  const opacity = intensity === 'full' ? 'opacity-95' : 'opacity-55';

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {/* sky wash */}
      <div className="absolute inset-0 bg-arcade-sky" />

      {/* purple stadium atmosphere wash for menu depth */}
      {intensity === 'soft' && (
        <>
          <div className="absolute inset-0 bg-gradient-to-b from-[#7B4DFF]/35 via-transparent to-[#3A1A8C]/45" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_40%,rgba(142,45,226,0.28),transparent_65%)]" />
        </>
      )}

      {/* soft depth vignette */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_70%,transparent_0%,rgba(26,42,108,0.18)_100%)]" />

      {/* fluffy clouds */}
      <div className="cloud cloud-a absolute left-[-4%] top-[8%] h-16 w-40 animate-cloud-drift" />
      <div className="cloud cloud-b absolute right-[8%] top-[14%] h-14 w-36 animate-cloud-drift-slow" />
      <div className="cloud cloud-c absolute left-[22%] top-[22%] h-12 w-28 animate-cloud-drift opacity-80" />
      <div className="cloud cloud-d absolute right-[28%] top-[6%] h-10 w-24 animate-cloud-drift-slow opacity-70" />
      <div className="cloud absolute left-[55%] top-[18%] h-11 w-28 animate-cloud-drift opacity-60" />

      {/* whimsical castle / arena — depth-blurred midground */}
      <svg
        className={`absolute bottom-[18%] left-1/2 w-[min(920px,140vw)] -translate-x-1/2 ${blur} ${opacity}`}
        viewBox="0 0 900 420"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <linearGradient id="towerA" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#C9A0FF" />
            <stop offset="100%" stopColor="#8E2DE2" />
          </linearGradient>
          <linearGradient id="towerB" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFB4E6" />
            <stop offset="100%" stopColor="#E05ACF" />
          </linearGradient>
          <linearGradient id="towerC" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FFE86A" />
            <stop offset="100%" stopColor="#FFB800" />
          </linearGradient>
          <filter id="softEdge">
            <feGaussianBlur stdDeviation="1.5" />
          </filter>
        </defs>

        {/* ground mounds */}
        <ellipse cx="200" cy="390" rx="180" ry="50" fill="#A56BFF" opacity="0.55" />
        <ellipse cx="700" cy="395" rx="200" ry="55" fill="#D46BFF" opacity="0.45" />
        <ellipse cx="450" cy="400" rx="280" ry="40" fill="#7A28E0" opacity="0.35" />

        {/* left castle block */}
        <g filter="url(#softEdge)">
          <rect x="70" y="180" width="130" height="200" rx="18" fill="url(#towerA)" stroke="#111" strokeWidth="5" />
          <rect x="55" y="160" width="40" height="50" rx="8" fill="#B57CFF" stroke="#111" strokeWidth="4" />
          <rect x="175" y="150" width="40" height="60" rx="8" fill="#B57CFF" stroke="#111" strokeWidth="4" />
          <rect x="100" y="220" width="36" height="44" rx="8" fill="#FFD200" stroke="#111" strokeWidth="3.5" />
          <rect x="145" y="280" width="36" height="44" rx="8" fill="#FFD200" stroke="#111" strokeWidth="3.5" />
          {/* battlements */}
          <rect x="78" y="155" width="28" height="30" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
          <rect x="118" y="148" width="28" height="36" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
          <rect x="158" y="155" width="28" height="30" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
        </g>

        {/* center pink tower */}
        <g filter="url(#softEdge)">
          <rect x="360" y="120" width="160" height="260" rx="22" fill="url(#towerB)" stroke="#111" strokeWidth="5" />
          <path
            d="M380 120 L400 70 L440 100 L480 55 L520 120 Z"
            fill="url(#towerC)"
            stroke="#111"
            strokeWidth="4.5"
            strokeLinejoin="round"
          />
          <rect x="410" y="200" width="60" height="70" rx="12" fill="#FFE86A" stroke="#111" strokeWidth="4" />
          <rect x="422" y="300" width="40" height="80" rx="10" fill="#5A1FB8" stroke="#111" strokeWidth="4" />
          <circle cx="440" cy="160" r="14" fill="#FFF" opacity="0.85" stroke="#111" strokeWidth="3" />
        </g>

        {/* right purple tower */}
        <g filter="url(#softEdge)">
          <rect x="640" y="160" width="150" height="220" rx="20" fill="url(#towerA)" stroke="#111" strokeWidth="5" />
          <rect x="620" y="200" width="45" height="70" rx="10" fill="#C9A0FF" stroke="#111" strokeWidth="4" />
          <rect x="770" y="190" width="45" height="80" rx="10" fill="#C9A0FF" stroke="#111" strokeWidth="4" />
          <rect x="675" y="230" width="40" height="48" rx="10" fill="#FFD200" stroke="#111" strokeWidth="3.5" />
          <rect x="720" y="300" width="40" height="48" rx="10" fill="#FF8C00" stroke="#111" strokeWidth="3.5" />
          <rect x="655" y="140" width="30" height="28" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
          <rect x="700" y="130" width="30" height="36" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
          <rect x="745" y="140" width="30" height="28" rx="6" fill="#9B4DFF" stroke="#111" strokeWidth="3" />
        </g>

        {/* floating pastel blocks (bokeh feel) */}
        <rect x="280" y="90" width="48" height="48" rx="12" fill="#FFB4E6" opacity="0.55" stroke="#111" strokeWidth="3" />
        <rect x="560" y="70" width="36" height="36" rx="10" fill="#FFE86A" opacity="0.5" stroke="#111" strokeWidth="3" />
        <circle cx="250" cy="140" r="22" fill="#7AD4FF" opacity="0.45" stroke="#111" strokeWidth="3" />
        <circle cx="820" cy="120" r="18" fill="#FF8C00" opacity="0.4" stroke="#111" strokeWidth="3" />
      </svg>

      {/* foreground soft light blobs */}
      <div className="absolute -left-16 top-32 h-40 w-48 rounded-[40%] bg-white/20 blur-md" />
      <div className="absolute -right-10 top-48 h-36 w-44 rounded-[40%] bg-mayhem-purple/25 blur-md" />
      <div className="absolute bottom-36 left-[8%] h-24 w-32 rounded-3xl bg-mayhem-yellow/20 blur-sm" />
    </div>
  );
}
