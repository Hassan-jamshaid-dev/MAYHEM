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
 * Body Swap HUD — minimal rounded MAYHEM arcade chrome.
 * Timer top, player colors/scores, swap ability — keeps arena clear.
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
  const swapCooldownMax = (state.entities.swapCooldown as number) ?? 5;
  const local = state.players.filter((p) => localPlayerIds.includes(p.id));
  const identityLocal = local.length <= 1 ? local : [];
  const shuffleFlash = (state.entities.shuffleFlash as number) ?? 0;
  const urgent = state.timeLeft <= 15;
  const localFire = identityLocal.find((p) => (p.fireBuff ?? 0) > 0);
  const ranked = [...state.players].sort(
    (a, b) => (b.alive ? b.hp ?? 0 : -1) - (a.alive ? a.hp ?? 0 : -1) || a.id.localeCompare(b.id)
  );

  const primary = identityLocal[0] ?? local[0];
  const cd = primary?.cooldown ?? 0;
  const swapReady = !!primary?.alive && cd <= 0.05;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 pb-28 sm:p-3 sm:pb-3 landscape:pb-24">
      {/* Compact title — left, doesn't crowd arena */}
      <div className="absolute left-2 top-2 flex max-w-[min(100%,280px)] items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C] px-2.5 py-1.5 shadow-[0_5px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:left-3 sm:top-3 sm:px-3 sm:py-2">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[48%] rounded-[12px] bg-gradient-to-b from-white/28 to-transparent" />
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-[2.5px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] shadow-[0_2px_0_0_rgba(0,0,0,0.35)]">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <path
              d="M7 12 A5 5 0 0 1 17 12"
              fill="none"
              stroke="#4A1F8E"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path
              d="M17 12 A5 5 0 0 1 7 12"
              fill="none"
              stroke="#111"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
            <path d="M17 8 L19 12 L14 12 Z" fill="#4A1F8E" stroke="#111" strokeWidth="1.2" />
            <path d="M7 16 L5 12 L10 12 Z" fill="#111" />
          </svg>
        </div>
        <div className="relative min-w-0">
          <div className="font-display text-[18px] font-bold leading-none tracking-wide text-white text-outline sm:text-[20px]">
            BODY SWAP
          </div>
          <div className="mt-1 truncate text-[10px] font-extrabold text-[#FFE86A] sm:text-[11px]">
            Ninja float duel!
          </div>
        </div>
      </div>

      {/* Timer — top center */}
      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black px-4 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:top-3 sm:px-5 sm:py-2 ${
          urgent
            ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
            : 'bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden className="relative">
          <circle cx="12" cy="13" r="7" stroke="#FFD200" strokeWidth="2.5" />
          <path d="M12 13 V9.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M9 4.5 H15 M12 4.5 V6" stroke="#FFD200" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
        <span className="relative font-display text-[22px] font-bold tabular-nums text-white text-outline sm:text-[26px]">
          {formatTime(state.timeLeft)}
        </span>
      </div>

      {/* Scores by color + shuffle + fire */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-3 sm:top-3">
        <div className="relative flex flex-col gap-1 overflow-hidden rounded-[16px] border-[3px] border-black bg-gradient-to-b from-[#6B3AB5]/95 via-[#4A1F8E]/95 to-[#2A0B5C]/95 px-2.5 py-2 shadow-[0_5px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.25)]">
          <span className="pointer-events-none absolute inset-x-2 top-1 h-[40%] rounded-[10px] bg-gradient-to-b from-white/22 to-transparent" />
          <div className="relative font-display text-[10px] font-bold text-[#FFE86A] text-outline">
            SCORE
          </div>
          {ranked.map((p) => (
            <div key={p.id} className="relative flex items-center gap-1.5">
              <span
                className={`h-3 w-3 rounded-full border-2 border-black ${p.alive ? '' : 'opacity-40'}`}
                style={{ background: p.color }}
              />
              <span
                className={`font-display text-xs font-bold tabular-nums text-outline sm:text-sm ${
                  p.alive ? 'text-white' : 'text-white/45'
                }`}
              >
                {p.alive ? Math.ceil(p.hp ?? 0) : '—'}
              </span>
            </div>
          ))}
        </div>

        <div
          className={`relative overflow-hidden rounded-full border-[3px] border-black px-2.5 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.35)] ${
            shuffleFlash > 0
              ? 'bg-gradient-to-b from-[#FFE86A] to-[#FFB800]'
              : 'bg-black/55'
          }`}
        >
          <span
            className={`font-display text-[10px] font-bold text-outline sm:text-xs ${
              shuffleFlash > 0 ? 'text-black' : 'text-white'
            }`}
          >
            Shuffle {shufflesDone}/{shufflesTotal}
          </span>
        </div>

        {localFire && (
          <div className="relative overflow-hidden rounded-full border-[3px] border-black bg-gradient-to-b from-[#FF8C00] to-[#C62828] px-2.5 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.35)]">
            <span className="font-display text-[10px] font-bold text-white text-outline sm:text-xs">
              FIRE 2× {localFire.fireBuff!.toFixed(0)}s
            </span>
          </div>
        )}
      </div>

      {/* Swap ability indicator — bottom center */}
      {primary?.alive && (
        <div className="absolute bottom-28 left-1/2 flex -translate-x-1/2 items-center gap-2 sm:bottom-3 landscape:bottom-24">
          <div
            className={`relative flex items-center gap-2 overflow-hidden rounded-full border-[3px] border-black px-3 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.25)] ${
              swapReady
                ? 'bg-gradient-to-b from-[#2ED33C] to-[#1A9A28]'
                : 'bg-gradient-to-b from-[#4A1F8E] to-[#2A0B5C]'
            }`}
          >
            <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/25 to-transparent" />
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden className="relative">
              <path
                d="M7 12 A5 5 0 0 1 17 12"
                fill="none"
                stroke="#FFE86A"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M17 12 A5 5 0 0 1 7 12"
                fill="none"
                stroke="#fff"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path d="M17 8 L19 12 L14 12 Z" fill="#FFE86A" />
              <path d="M7 16 L5 12 L10 12 Z" fill="#fff" />
            </svg>
            <span className="relative font-display text-xs font-bold text-white text-outline sm:text-sm">
              {swapReady ? 'SWAP READY' : `SWAP ${cd.toFixed(1)}s`}
            </span>
            {!swapReady && (
              <span className="relative h-1.5 w-14 overflow-hidden rounded-full border border-black/60 bg-black/40">
                <span
                  className="block h-full rounded-full bg-[#FFD200]"
                  style={{
                    width: `${Math.max(4, (1 - cd / swapCooldownMax) * 100)}%`,
                  }}
                />
              </span>
            )}
          </div>
        </div>
      )}

      {/* Self-only true identity */}
      <div className="absolute bottom-28 left-2 flex flex-col gap-1 sm:bottom-3 sm:left-3 landscape:bottom-24">
        {identityLocal.map((p) => {
          const trueHex = p.trueColor || p.color;
          const name = colorName(trueHex);
          return (
            <div
              key={p.id}
              className="flex items-center gap-1.5 overflow-hidden rounded-full border-[2.5px] border-black bg-gradient-to-b from-[#4A1F8E]/90 to-[#2A0B5C]/85 px-2 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.4)]"
              title="Only you see your true color"
            >
              <span className="relative flex h-4 w-4 items-center justify-center">
                <span
                  className="absolute inset-0 rounded-full border-2 border-black"
                  style={{ background: p.color }}
                />
                <span
                  className="relative h-2 w-2 rounded-full border border-black/80"
                  style={{ background: trueHex }}
                />
              </span>
              <span className="font-display text-[10px] font-bold text-white text-outline">
                true: {name}
              </span>
            </div>
          );
        })}
        {local.length > 1 && (
          <div className="rounded-full border-[2.5px] border-black bg-black/55 px-2 py-0.5 font-display text-[9px] font-bold text-white/90 text-outline shadow-[0_2px_0_0_rgba(0,0,0,0.35)]">
            Paint lies — true IDs secret
          </div>
        )}
      </div>

      {/* Paint legend */}
      <div className="absolute bottom-28 right-2 flex items-center gap-1 rounded-full border-[2.5px] border-black bg-[#2A0B5C]/75 px-2 py-1 shadow-[0_2px_0_0_rgba(0,0,0,0.35)] sm:bottom-3 sm:right-3 landscape:bottom-24">
        <span className="font-display text-[9px] font-bold text-[#FFE86A] text-outline">PAINT</span>
        {PLAYER_COLORS.map((c) => (
          <span
            key={c}
            className="h-3 w-3 rounded-full border-2 border-black shadow-[0_1px_0_0_rgba(0,0,0,0.35)]"
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );
}
