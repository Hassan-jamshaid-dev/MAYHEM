import type { GameStateSnapshot } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Minimal arcade HUD for Bumper Brawl — timer + cars alive. */
export default function BumperHud({ state }: { state: GameStateSnapshot }) {
  const total = state.players.length;
  const alive = state.players.filter((p) => p.alive).length;
  const urgent = state.timeLeft <= 15;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 pb-28 sm:p-3 sm:pb-3 landscape:pb-24">
      <div className="absolute left-2 top-2 flex max-w-[min(100%,320px)] items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black bg-gradient-to-b from-[#3DB8FF] via-[#0095FF] to-[#0066CC] px-2.5 py-1.5 shadow-[0_5px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.28)] sm:left-3 sm:top-3 sm:px-3 sm:py-2">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[48%] rounded-[12px] bg-gradient-to-b from-white/28 to-transparent" />
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-[2.5px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] shadow-[0_2px_0_0_rgba(0,0,0,0.35)]">
          <svg width="22" height="16" viewBox="0 0 22 16" aria-hidden>
            <rect x="1" y="4" width="20" height="9" rx="4" fill="#FF3B3B" stroke="#111" strokeWidth="1.5" />
            <circle cx="6" cy="13" r="2.2" fill="#111" />
            <circle cx="16" cy="13" r="2.2" fill="#111" />
            <rect x="5" y="5.5" width="12" height="3.5" rx="1.5" fill="#fff" opacity="0.55" />
          </svg>
        </div>
        <div className="relative min-w-0">
          <div className="font-display text-[17px] font-bold leading-none tracking-wide text-white text-outline sm:text-[19px]">
            BUMPER BRAWL
          </div>
          <div className="mt-1 truncate text-[10px] font-extrabold text-[#FFE86A] sm:text-[11px]">
            Knock rivals off the rim!
          </div>
        </div>
      </div>

      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black px-4 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:top-3 sm:px-5 sm:py-2 ${
          urgent
            ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
            : 'bg-gradient-to-b from-[#3DB8FF] via-[#0095FF] to-[#0066CC]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <span className="relative font-display text-[22px] font-bold tabular-nums text-white text-outline sm:text-[26px]">
          {formatTime(state.timeLeft)}
        </span>
      </div>

      <div className="absolute right-2 top-2 flex items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black bg-gradient-to-b from-[#3DB8FF] via-[#0095FF] to-[#0066CC] px-3.5 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:right-3 sm:top-3 sm:px-4 sm:py-2">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <span className="relative font-display text-base font-bold text-white text-outline sm:text-lg">
          {alive}/{total} cars
        </span>
      </div>
    </div>
  );
}
