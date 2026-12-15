import type { GameStateSnapshot } from '@mayhem/shared';
import { peObjectiveParts } from '@mayhem/shared';

function formatTime(sec: number) {
  const s = Math.max(0, Math.ceil(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/** HUD matching Prison Escape mockup: prisoners, timer, keys, objective. */
export default function PrisonEscapeHud({
  state,
  localPlayerIds,
}: {
  state: GameStateSnapshot;
  localPlayerIds: string[];
}) {
  const inserted = (state.entities.keysInserted as number) ?? 0;
  const keysTotal = (state.entities.keysTotal as number) ?? 3;
  const prisonersAlive = (state.entities.prisonersAlive as number) ?? 0;
  const prisonersTotal = (state.entities.prisonersTotal as number) ?? 0;
  const unlocked = !!(state.entities.unlocked as boolean);
  const carrying = ((state.entities.keys as Array<{ state: string; carrierId?: string }>) || []).some(
    (k) => k.state === 'carried' && k.carrierId && localPlayerIds.includes(k.carrierId)
  );
  const parts = peObjectiveParts({ inserted, unlocked, carrying });
  const urgent = state.timeLeft <= 15;
  const local =
    state.players.find((p) => localPlayerIds.includes(p.id)) || state.players[0];
  const role = local?.role === 'guard' ? 'GUARD' : 'PRISONER';
  const roleColor = local?.role === 'guard' ? '#3D6BB3' : '#FF8C00';

  // Instant laser kill: progress bar unused; flash on capture event for the local prisoner.
  const events =
    (state.entities.events as Array<{ type: string; prisonerId?: string }>) || [];
  const justCaught = events.some(
    (e) => e.type === 'capture' && !!e.prisonerId && localPlayerIds.includes(e.prisonerId)
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-20 p-2 pb-28 sm:p-3 sm:pb-3 landscape:pb-24">
      {/* Prisoners — top left */}
      <div className="absolute left-2 top-2 flex items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black/85 bg-[#1a2744]/88 px-2.5 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4)] backdrop-blur-sm sm:left-3 sm:top-3 sm:px-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-gradient-to-b from-[#FFB347] to-[#FF8C00] shadow-[inset_0_2px_0_rgba(255,255,255,0.35)]">
          <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
            <circle cx="12" cy="8" r="4" fill="#111" />
            <path d="M6 20 C6 15 9 13 12 13 S18 15 18 20" fill="#111" />
          </svg>
        </div>
        <span className="font-display text-[18px] font-bold tabular-nums text-white text-outline sm:text-[20px]">
          {prisonersAlive}/{Math.max(1, prisonersTotal)}
        </span>
      </div>

      {/* Timer — top center */}
      <div
        className={`absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black/85 px-4 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4)] backdrop-blur-sm sm:top-3 sm:px-5 ${
          urgent ? 'bg-[#6b1a1a]/90 animate-pulse' : 'bg-[#1a2744]/88'
        }`}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden>
          <circle cx="12" cy="13" r="8" fill="none" stroke="#FFE86A" strokeWidth="2.2" />
          <path
            d="M12 9 V13 L15 15"
            stroke="#FFE86A"
            strokeWidth="2.2"
            strokeLinecap="round"
            fill="none"
          />
          <rect x="9" y="3" width="6" height="3" rx="1" fill="#FFE86A" />
        </svg>
        <span
          className={`font-display text-[20px] font-bold tabular-nums text-outline sm:text-[24px] ${
            urgent ? 'text-[#FF8A8A]' : 'text-white'
          }`}
        >
          {formatTime(state.timeLeft)}
        </span>
      </div>

      {/* Keys + role — top right */}
      <div className="absolute right-2 top-2 flex flex-col items-end gap-1.5 sm:right-3 sm:top-3">
        <div className="flex items-center gap-2 overflow-hidden rounded-[18px] border-[3px] border-black/85 bg-[#1a2744]/88 px-2.5 py-1.5 shadow-[0_4px_0_0_rgba(0,0,0,0.4)] backdrop-blur-sm">
          <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] shadow-[inset_0_2px_0_rgba(255,255,255,0.4)]">
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden>
              <circle cx="8" cy="12" r="4" fill="#111" />
              <rect x="11" y="10.5" width="10" height="3" rx="1" fill="#111" />
              <rect x="17" y="13.5" width="2.5" height="4" fill="#111" />
            </svg>
          </div>
          <span className="font-display text-[18px] font-bold tabular-nums text-[#FFE86A] text-outline sm:text-[20px]">
            {inserted} / {keysTotal}
          </span>
        </div>
        <div
          className="relative overflow-hidden rounded-full border-[3px] border-black px-3 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.4)]"
          style={{ background: `linear-gradient(180deg, ${roleColor}, #111)` }}
        >
          <span className="font-display text-xs font-bold text-white text-outline sm:text-sm">
            {role}
          </span>
        </div>
        {unlocked && (
          <div className="rounded-full border-[3px] border-black bg-gradient-to-b from-[#3DFF7A] to-[#1B9E4B] px-2.5 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.4)]">
            <span className="font-display text-[10px] font-bold text-black sm:text-xs">
              VAULT OPEN
            </span>
          </div>
        )}
        {carrying && !unlocked && (
          <div className="rounded-full border-[3px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFB800] px-2.5 py-1 shadow-[0_3px_0_0_rgba(0,0,0,0.4)]">
            <span className="font-display text-[10px] font-bold text-black sm:text-xs">
              CARRYING KEY
            </span>
          </div>
        )}
      </div>

      {/* Objective — bottom center */}
      <div className="absolute bottom-28 left-1/2 w-[min(92%,360px)] -translate-x-1/2 overflow-hidden rounded-[18px] border-[3px] border-black/75 bg-[#1a2744]/90 px-3 py-2 text-center shadow-[0_4px_0_0_rgba(0,0,0,0.4)] sm:bottom-4 sm:w-[min(92%,420px)] sm:px-4 landscape:bottom-24">
        <span className="font-display text-[13px] font-bold text-white text-outline sm:text-[15px]">
          {parts.before}
          {parts.highlight && (
            <span className="text-[#FFE86A]">{parts.highlight}</span>
          )}
          {parts.after}
        </span>
        {justCaught && (
          <div className="mt-1.5 animate-pulse rounded-full border-2 border-black bg-gradient-to-r from-[#FF6B6B] to-[#FF3B3B] px-3 py-0.5">
            <span className="font-display text-[11px] font-bold text-white text-outline sm:text-xs">
              CAUGHT!
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
