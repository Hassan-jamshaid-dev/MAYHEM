import type { GameStateSnapshot } from '@mayhem/shared';
import { PLAYER_COLORS } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function colorName(hex: string): string {
  const h = hex.toUpperCase();
  const map: Record<string, string> = {
    '#0095FF': 'Blue',
    '#FFD200': 'Yellow',
    '#FF3B3B': 'Red',
    '#2ED33C': 'Green',
  };
  return map[h] || 'You';
}

/**
 * Body Swap arcade HUD chrome — chunky outlines, Luckiest Guy display font.
 * True/inner identity is shown ONLY for local player(s) — never spoil others.
 */
export default function BodySwapHud({
  state,
  localPlayerIds,
}: {
  state: GameStateSnapshot;
  localPlayerIds: string[];
}) {
  const shufflesDone = (state.entities.shufflesDone as number) ?? 0;
  const shufflesTotal = (state.entities.shufflesTotal as number) ?? 3;
  const alive = state.players.filter((p) => p.alive).length;
  const local = state.players.filter((p) => localPlayerIds.includes(p.id));
  // Shared-screen offline: never list everyone's true IDs (would spoil disguise).
  // Online clients only receive their own id in localPlayerIds.
  const identityLocal = local.length <= 1 ? local : [];
  const shuffleFlash = (state.entities.shuffleFlash as number) ?? 0;
  const urgent = state.timeLeft <= 15;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 sm:p-3">
      {/* Title plaque */}
      <div className="absolute left-2 top-2 flex max-w-[min(100%,360px)] items-center gap-2.5 overflow-hidden rounded-[22px] border-[3.5px] border-black bg-gradient-to-b from-[#E0B46E] via-[#C9A26B] to-[#7A4A22] px-3 py-2 shadow-[0_6px_0_0_rgba(0,0,0,0.4)] sm:left-3 sm:top-3 sm:px-4 sm:py-2.5">
        <span className="pointer-events-none absolute inset-x-2 top-1.5 h-[48%] rounded-[14px] bg-gradient-to-b from-white/30 to-transparent" />
        <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] border-[3px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] shadow-[0_3px_0_0_rgba(0,0,0,0.35)] sm:h-12 sm:w-12">
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
            <path
              d="M5 15 L13 4 L15 6 L9 15 Z"
              fill="#EEF2FA"
              stroke="#111"
              strokeWidth="1.7"
            />
            <path d="M15 6 L19 2 L21 4 L17 8 Z" fill="#EEF2FA" stroke="#111" strokeWidth="1.7" />
            <path d="M8 16 L6 21" stroke="#FF8C00" strokeWidth="2.6" strokeLinecap="round" />
            <circle cx="12" cy="14" r="2.2" fill="#FFD200" stroke="#111" strokeWidth="1.4" />
          </svg>
        </div>
        <div className="relative min-w-0">
          <div className="font-display text-[22px] font-bold leading-none tracking-wide text-white text-outline sm:text-[26px]">
            BODY SWAP
          </div>
          <div className="mt-1.5 truncate text-[11px] font-extrabold text-white/95 sm:text-xs">
            Clash · swap · trust no paint!
          </div>
        </div>
      </div>

      {/* Timer */}
      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2.5 overflow-hidden rounded-full border-[3.5px] border-black px-4 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4)] sm:top-3 sm:px-5 sm:py-2 ${
          urgent
            ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
            : 'bg-gradient-to-b from-[#E0B46E] via-[#C9A26B] to-[#7A4A22]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden className="relative">
          <circle cx="12" cy="13" r="7" stroke="#fff" strokeWidth="2.5" />
          <path d="M12 13 V9.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9 4.5 H15 M12 4.5 V6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="relative font-display text-[22px] font-bold tabular-nums text-white text-outline sm:text-[26px]">
          {formatTime(state.timeLeft)}
        </span>
      </div>

      {/* Alive + shuffle pips */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-2 sm:right-3 sm:top-3">
        <div className="relative flex items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black bg-gradient-to-b from-[#E0B46E] via-[#C9A26B] to-[#7A4A22] px-3.5 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4)] sm:px-4 sm:py-2">
          <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
          <svg width="20" height="16" viewBox="0 0 24 18" fill="none" aria-hidden className="relative">
            <circle cx="8" cy="5.5" r="3" fill="#fff" stroke="#111" strokeWidth="1.2" />
            <circle cx="16" cy="5.5" r="3" fill="#fff" stroke="#111" strokeWidth="1.2" />
            <path
              d="M2 16 C2.8 11.8 5 10 8 10 S13.2 11.8 14 16"
              fill="#fff"
              stroke="#111"
              strokeWidth="1.2"
            />
            <path
              d="M10 16 C10.8 11.8 13 10 16 10 S21.2 11.8 22 16"
              fill="#fff"
              stroke="#111"
              strokeWidth="1.2"
            />
          </svg>
          <span className="relative font-display text-base font-bold text-white text-outline sm:text-lg">
            {alive} Alive
          </span>
        </div>

        <div
          className={`relative overflow-hidden rounded-[14px] border-[3px] border-black px-3 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.35)] ${
            shuffleFlash > 0
              ? 'bg-gradient-to-b from-[#FFE86A] to-[#FFB800]'
              : 'bg-black/60'
          }`}
        >
          <div
            className={`font-display text-xs font-bold text-outline sm:text-sm ${
              shuffleFlash > 0 ? 'text-black' : 'text-white'
            }`}
          >
            Shuffles {shufflesDone}/{shufflesTotal}
          </div>
          <div className="mt-1 flex items-center gap-1">
            {Array.from({ length: shufflesTotal }).map((_, i) => (
              <span
                key={i}
                className={`h-2.5 w-2.5 rounded-full border-2 border-black ${
                  i < shufflesDone ? 'bg-[#FFD200]' : 'bg-[#3a2a18]'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Self-only true identity (hidden on shared-screen multi-local) */}
      <div className="absolute bottom-2 left-2 flex flex-col gap-1.5 sm:bottom-3 sm:left-3">
        {identityLocal.map((p) => {
          const trueHex = p.trueColor || p.color;
          const name = colorName(trueHex);
          return (
            <div
              key={p.id}
              className="flex items-center gap-2 overflow-hidden rounded-full border-[3px] border-black bg-gradient-to-b from-black/70 to-black/55 px-2.5 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4)]"
              title="Only you see your true color"
            >
              <span className="relative flex h-5 w-5 items-center justify-center">
                <span
                  className="absolute inset-0 rounded-full border-2 border-black"
                  style={{ background: p.color }}
                />
                <span
                  className="relative h-2.5 w-2.5 rounded-full border border-black/80"
                  style={{ background: trueHex }}
                />
              </span>
              <span className="font-display text-[11px] font-bold text-white text-outline sm:text-xs">
                true: {name}
              </span>
            </div>
          );
        })}
        {local.length > 1 && (
          <div className="rounded-full border-[3px] border-black bg-black/55 px-2.5 py-1 font-display text-[10px] font-bold text-white/90 text-outline shadow-[0_3px_0_0_rgba(0,0,0,0.35)]">
            Trust the paint — true IDs stay secret
          </div>
        )}
      </div>

      {/* Outer paint legend */}
      <div className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full border-[3px] border-black bg-black/55 px-2 py-1.5 shadow-[0_3px_0_0_rgba(0,0,0,0.35)] sm:bottom-3 sm:right-3">
        <span className="font-display text-[10px] font-bold text-white/80 text-outline">PAINT</span>
        {PLAYER_COLORS.map((c) => (
          <span
            key={c}
            className="h-3.5 w-3.5 rounded-full border-2 border-black shadow-[0_2px_0_0_rgba(0,0,0,0.35)]"
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}
