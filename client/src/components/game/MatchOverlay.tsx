import type { GameStateSnapshot } from '@mayhem/shared';
import Stickman from '../ui/Stickman';
import ChunkyButton from '../ui/ChunkyButton';

type Toast = { id: number; text: string; color?: string };

export type IntermissionStanding = {
  guestId: string;
  displayName: string;
  color: string;
  score: number;
};

/**
 * Shared match chrome: countdown GO!, elim toasts, winner celebration, end flash,
 * and tournament between-round intermission with running totals + Continue.
 */
export default function MatchOverlay({
  countdown,
  toasts,
  winnerName,
  winnerColor,
  ending,
  goFlash,
  intermission,
  intermissionStandings,
  intermissionRoundLabel,
  onContinue,
}: {
  countdown: number | null;
  toasts: Toast[];
  winnerName: string | null;
  winnerColor?: string;
  ending: boolean;
  goFlash: boolean;
  state?: GameStateSnapshot | null;
  intermission?: boolean;
  intermissionStandings?: IntermissionStanding[];
  intermissionRoundLabel?: string;
  onContinue?: () => void;
}) {
  return (
    <div
      className={`absolute inset-0 z-30 overflow-hidden ${
        intermission ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
    >
      {countdown !== null && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/25">
          <span
            key={countdown}
            className="animate-btn-pop font-display text-7xl font-bold text-white text-outline sm:text-9xl"
          >
            {countdown}
          </span>
        </div>
      )}

      {goFlash && (
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="animate-btn-pop font-display text-6xl font-bold text-[#FFE86A] text-outline sm:text-8xl">
            GO!
          </span>
        </div>
      )}

      {/* Top-center toasts — keep clear of HUD + volume chrome */}
      <div className="absolute left-1/2 top-14 flex w-[min(92%,420px)] -translate-x-1/2 flex-col items-center gap-2 sm:top-24">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-panel-in rounded-full border-[3px] border-black bg-[#2A0B5C]/90 px-4 py-1.5 font-display text-sm font-bold text-white text-outline shadow-[0_4px_0_0_rgba(0,0,0,0.35)]"
            style={t.color ? { boxShadow: `0 4px 0 0 rgba(0,0,0,0.35), inset 0 0 0 2px ${t.color}` } : undefined}
          >
            {t.text}
          </div>
        ))}
      </div>

      {intermission && !ending && (
        <div className="absolute inset-0 flex flex-col items-center justify-center overflow-y-auto bg-[#1a0a40]/72 px-3 py-4 sm:px-4">
          <div className="animate-panel-in my-auto w-full max-w-md rounded-[28px] border-[4px] border-black bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C] p-4 text-center shadow-[0_10px_0_0_rgba(0,0,0,0.45)] sm:p-6">
            <div className="font-display text-sm font-bold uppercase tracking-widest text-[#FFE86A] text-outline">
              Round complete
            </div>
            {intermissionRoundLabel && (
              <div className="mt-1 font-display text-xl font-bold text-white text-outline">
                {intermissionRoundLabel}
              </div>
            )}
            <div className="mt-4 space-y-2 text-left">
              {(intermissionStandings || []).map((s, i) => (
                <div
                  key={s.guestId}
                  className="flex items-center gap-3 rounded-xl border-[3px] border-black bg-white/95 px-3 py-2 shadow-chunky-sm"
                >
                  <Stickman color={s.color} pose={i === 0 ? 'cheer' : 'idle'} size={36} showCrown={i === 0} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-display text-sm font-bold text-mayhem-navy">
                      #{i + 1} {s.displayName}
                    </div>
                  </div>
                  <div className="font-display text-lg font-bold text-mayhem-navy">{s.score}</div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex justify-center">
              <ChunkyButton
                variant="yellow"
                size="lg"
                className="min-h-[52px] min-w-[180px]"
                onClick={() => onContinue?.()}
              >
                Continue
              </ChunkyButton>
            </div>
          </div>
        </div>
      )}

      {winnerName && (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#2A0B5C]/55 via-transparent to-[#2A0B5C]/7">
          <div className="animate-btn-pop relative overflow-hidden rounded-[28px] border-[4px] border-black bg-gradient-to-b from-[#6B3AB5] via-[#4A1F8E] to-[#2A0B5C] px-8 py-6 text-center shadow-[0_10px_0_0_rgba(0,0,0,0.45),inset_0_0_0_3px_rgba(255,210,0,0.4)]">
            <span className="pointer-events-none absolute inset-x-4 top-2 h-[42%] rounded-[18px] bg-gradient-to-b from-white/25 to-transparent" />
            <div className="font-display text-sm font-bold uppercase tracking-widest text-[#FFE86A] text-outline">
              Winner
            </div>
            <div
              className="mt-2 font-display text-4xl font-bold text-white text-outline sm:text-5xl"
              style={winnerColor ? { textShadow: `0 0 24px ${winnerColor}` } : undefined}
            >
              {winnerName}
            </div>
            <div className="mt-3 font-display text-lg font-bold text-[#FFD200] text-outline">
              👑 Takes the crown!
            </div>
          </div>
        </div>
      )}

      {ending && !winnerName && (
        <div className="absolute inset-0 bg-[#1a0a40]/45 transition-opacity" />
      )}
    </div>
  );
}
