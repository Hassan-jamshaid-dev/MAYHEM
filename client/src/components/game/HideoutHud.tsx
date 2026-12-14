import type { GameStateSnapshot } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** Minimal arcade HUD for Hideout — role, timer, runners left / head start. */
export default function HideoutHud({
  state,
  localPlayerIds,
}: {
  state: GameStateSnapshot;
  localPlayerIds: string[];
}) {
  const headstart = (state.entities.headstartLeft as number) ?? 0;
  const runners = state.players.filter((p) => p.role === 'runner');
  const runnersAlive = runners.filter((p) => p.alive).length;
  const local =
    state.players.find((p) => localPlayerIds.includes(p.id)) || state.players[0];
  const role = local?.role === 'seeker' ? 'SEEKER' : 'RUNNER';
  const roleColor = local?.role === 'seeker' ? '#FF3B3B' : '#2ED33C';
  const urgent = headstart <= 0 && state.timeLeft <= 15;
  const pingActive = !!(
    state.entities.ping ||
    ((state.entities.pings as unknown[]) || []).length
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 sm:p-3">
      <div className="absolute left-2 top-2 flex max-w-[min(100%,300px)] items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black bg-gradient-to-b from-[#2ECC71] via-[#1B9E4B] to-[#0E6B32] px-2.5 py-1.5 shadow-[0_5px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.28)] sm:left-3 sm:top-3 sm:px-3 sm:py-2">
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[48%] rounded-[12px] bg-gradient-to-b from-white/28 to-transparent" />
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border-[2.5px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] shadow-[0_2px_0_0_rgba(0,0,0,0.35)]">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="9" r="4" fill="#111" />
            <path d="M6 20 C6 15 9 13 12 13 S18 15 18 20" fill="#111" />
            <path d="M8 8 H16" stroke="#FFD200" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <div className="relative min-w-0">
          <div className="font-display text-[18px] font-bold leading-none tracking-wide text-white text-outline sm:text-[20px]">
            HIDEOUT
          </div>
          <div className="mt-1 truncate text-[10px] font-extrabold text-[#FFE86A] sm:text-[11px]">
            Maze hunt — use cover!
          </div>
        </div>
      </div>

      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 overflow-hidden rounded-full border-[3.5px] border-black px-4 py-1.5 shadow-[0_6px_0_0_rgba(0,0,0,0.4),inset_0_0_0_2px_rgba(255,210,0,0.3)] sm:top-3 sm:px-5 sm:py-2 ${
          headstart > 0
            ? 'bg-gradient-to-b from-[#FFE86A] to-[#FFB800]'
            : urgent
              ? 'bg-gradient-to-b from-[#FF6B6B] to-[#C62828]'
              : 'bg-gradient-to-b from-[#2ECC71] via-[#1B9E4B] to-[#0E6B32]'
        }`}
      >
        <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/28 to-transparent" />
        <span
          className={`relative font-display text-[20px] font-bold tabular-nums text-outline sm:text-[24px] ${
            headstart > 0 ? 'text-black' : 'text-white'
          }`}
        >
          {headstart > 0 ? `HIDE ${Math.ceil(headstart)}s` : formatTime(state.timeLeft)}
        </span>
      </div>

      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-3 sm:top-3">
        <div
          className="relative overflow-hidden rounded-full border-[3px] border-black px-3 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4)]"
          style={{
            background: `linear-gradient(180deg, ${roleColor}, #111)`,
          }}
        >
          <span className="pointer-events-none absolute inset-x-2 top-1 h-[50%] rounded-full bg-gradient-to-b from-white/25 to-transparent" />
          <span className="relative font-display text-sm font-bold text-white text-outline">
            {role}
          </span>
        </div>
        <div className="relative overflow-hidden rounded-full border-[3px] border-black bg-black/55 px-3 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.35)]">
          <span className="font-display text-[11px] font-bold text-white text-outline sm:text-xs">
            {runnersAlive}/{Math.max(1, runners.length)} runners
          </span>
        </div>
        {pingActive && local?.role === 'seeker' && (
          <div className="relative overflow-hidden rounded-full border-[3px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] px-2.5 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.35)]">
            <span className="font-display text-[10px] font-bold text-black text-outline sm:text-xs">
              AREA PING
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
