import type { GameStateSnapshot } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function colorLabel(hex: string): string {
  const h = hex.toUpperCase();
  const map: Record<string, string> = {
    '#0095FF': 'Blue',
    '#FFD200': 'Yellow',
    '#FF3B3B': 'Red',
    '#2ED33C': 'Green',
  };
  return map[h] || 'Player';
}

/** Live Scores + timer + tip — matches the sky-castle King of the Hill mockup. */
export default function KingOfTheHillHud({ state }: { state: GameStateSnapshot }) {
  const urgent = state.timeLeft <= 15;
  const ranked = [...state.players].sort(
    (a, b) => b.score - a.score || a.id.localeCompare(b.id)
  );
  const onHill = new Set((state.entities.onHill as string[]) || []);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 pb-28 sm:p-3 sm:pb-3 landscape:pb-24">
      {/* Live Scores — top left */}
      <div className="absolute left-2 top-2 overflow-hidden rounded-[16px] border-[3px] border-black bg-gradient-to-b from-[#4A4A55] via-[#2E2E38] to-[#1A1A22] px-3 py-2 shadow-[0_5px_0_0_rgba(0,0,0,0.45),inset_0_0_0_2px_rgba(255,210,0,0.2)] sm:left-3 sm:top-3">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[40%] rounded-[10px] bg-gradient-to-b from-white/18 to-transparent" />
        <div className="relative mb-1.5 font-display text-[11px] font-bold tracking-wide text-[#FFE86A] text-outline sm:text-xs">
          Live Scores
        </div>
        <div className="relative flex flex-col gap-1">
          {ranked.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <span
                className={`h-3 w-3 shrink-0 rounded-full border-2 border-black ${
                  onHill.has(p.id) ? 'ring-2 ring-[#FFD200]' : ''
                }`}
                style={{ background: p.color }}
              />
              <span className="min-w-[3.2rem] font-display text-[11px] font-bold text-white text-outline sm:text-xs">
                {colorLabel(p.color)}
              </span>
              <span className="font-display text-sm font-bold tabular-nums text-white text-outline sm:text-base">
                {Math.floor(p.score)}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Timer — top center */}
      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 overflow-hidden rounded-[14px] border-[3px] border-black px-3.5 py-1.5 shadow-[0_5px_0_0_rgba(0,0,0,0.45),inset_0_0_0_2px_rgba(255,210,0,0.25)] sm:top-3 sm:px-4 sm:py-2 ${
          urgent
            ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
            : 'bg-gradient-to-b from-[#4A4A55] via-[#2E2E38] to-[#1A1A22]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/22 to-transparent" />
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="relative">
          <circle cx="12" cy="13" r="7" stroke="#FFD200" strokeWidth="2.4" />
          <path d="M12 13 V9.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M9 4.5 H15 M12 4.5 V6" stroke="#FFD200" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span className="relative font-display text-[22px] font-bold tabular-nums text-white text-outline sm:text-[26px]">
          {formatTime(state.timeLeft)}
        </span>
      </div>

      {/* Tip — top right */}
      <div className="absolute right-2 top-2 max-w-[min(100%,240px)] overflow-hidden rounded-[16px] border-[3px] border-black bg-gradient-to-b from-[#4A4A55] via-[#2E2E38] to-[#1A1A22] px-3 py-2 shadow-[0_5px_0_0_rgba(0,0,0,0.45),inset_0_0_0_2px_rgba(255,210,0,0.2)] sm:right-3 sm:top-3">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[40%] rounded-[10px] bg-gradient-to-b from-white/18 to-transparent" />
        <div className="relative flex items-start gap-2">
          <svg width="28" height="24" viewBox="0 0 28 24" aria-hidden className="relative shrink-0">
            <path d="M4 16 L6 6 L10 12 L14 2 L18 12 L22 6 L24 16 Z" fill="#FFD200" stroke="#111" strokeWidth="1.5" />
            <rect x="4" y="16" width="20" height="5" rx="1.5" fill="#FFD200" stroke="#111" strokeWidth="1.5" />
            <circle cx="14" cy="3" r="2" fill="#FF3B3B" stroke="#111" strokeWidth="1" />
          </svg>
          <div className="relative min-w-0">
            <div className="font-display text-[13px] font-bold leading-tight tracking-wide text-[#FFD200] text-outline sm:text-sm">
              KING OF THE HILL
            </div>
            <div className="mt-0.5 text-[10px] font-extrabold leading-snug text-white/90 sm:text-[11px]">
              Stay on the hill and score the most points!
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
