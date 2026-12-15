import type { GameStateSnapshot } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Arcade HUD overlay matching the Hex Fall sky-kingdom mockup. */
export default function HexFallHud({ state }: { state: GameStateSnapshot }) {
  const total = state.players.length;
  const alive = state.players.filter((p) => p.alive).length;
  const label = `${alive}/${total} Alive`;
  const urgent = state.timeLeft <= 15;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 pb-28 sm:p-3 sm:pb-3 landscape:pb-24">
      {/* Title banner — top left, purple/gold chrome */}
      <div className="absolute left-2 top-2 flex max-w-[min(100%,360px)] items-center gap-2.5 overflow-hidden rounded-[22px] border-[3.5px] border-black bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C] px-3 py-2 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.35)] sm:left-3 sm:top-3 sm:gap-3 sm:px-4 sm:py-2.5">
        <span className="pointer-events-none absolute inset-x-2 top-1.5 h-[48%] rounded-[14px] bg-gradient-to-b from-white/30 to-transparent" />
        <span className="pointer-events-none absolute inset-x-3 bottom-1.5 h-[2px] rounded-full bg-[#FFD200]/60" />
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center sm:h-12 sm:w-12">
          <svg width="44" height="44" viewBox="0 0 44 44" aria-hidden>
            <polygon
              points="22,3 39,13 39,31 22,41 5,31 5,13"
              fill="#FFD200"
              stroke="#111"
              strokeWidth="3"
            />
            <polygon
              points="22,11 32,17 32,27 22,33 12,27 12,17"
              fill="#FFE86A"
              stroke="#8E2DE2"
              strokeWidth="2"
            />
            <ellipse cx="18" cy="16" rx="5" ry="3" fill="#fff" opacity="0.5" />
          </svg>
        </div>
        <div className="relative min-w-0">
          <div className="font-display text-xl font-bold leading-none tracking-wide text-white text-outline sm:text-2xl">
            HEX FALL
          </div>
          <div className="mt-1.5 truncate text-[11px] font-extrabold text-[#FFE86A] sm:text-xs">
            Survive the disappearing hexagons!
          </div>
        </div>
      </div>

      {/* Timer pill — top center */}
      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2.5 overflow-hidden rounded-full border-[3.5px] border-black px-4 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:top-3 sm:px-5 sm:py-2 ${
          urgent
            ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
            : 'bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="relative">
          <circle cx="12" cy="13" r="7" stroke="#FFD200" strokeWidth="2.4" />
          <path d="M12 13 V9.5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M9 4.5 H15 M12 4.5 V6" stroke="#FFD200" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
        <span className="relative font-display text-xl font-bold tabular-nums text-white text-outline sm:text-2xl">
          {formatTime(state.timeLeft)}
        </span>
      </div>

      {/* Player count — top right */}
      <div className="absolute right-2 top-2 flex items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C] px-3.5 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:right-3 sm:top-3 sm:px-4 sm:py-2">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <svg width="22" height="18" viewBox="0 0 24 20" fill="none" aria-hidden className="relative">
          <circle cx="8" cy="6" r="3.2" fill="#FFD200" stroke="#111" strokeWidth="1.2" />
          <circle cx="16" cy="6" r="3.2" fill="#fff" stroke="#111" strokeWidth="1.2" />
          <path d="M2 17 C2.8 12.5 5 10.5 8 10.5 S13.2 12.5 14 17" fill="#FFD200" stroke="#111" strokeWidth="1.2" />
          <path d="M10 17 C10.8 12.5 13 10.5 16 10.5 S21.2 12.5 22 17" fill="#fff" stroke="#111" strokeWidth="1.2" />
        </svg>
        <span className="relative font-display text-base font-bold text-white text-outline sm:text-lg">
          {label}
        </span>
      </div>
    </div>
  );
}
