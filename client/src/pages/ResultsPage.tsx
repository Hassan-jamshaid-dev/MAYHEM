import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import Stickman from '../components/ui/Stickman';
import { useMatch } from '../state/MatchContext';
import { useGuest } from '../state/GuestContext';
import { matchBridge } from './LobbyPage';
import { PLAYER_COLORS } from '@mayhem/shared';
import { Sfx } from '../game/sfx';

export default function ResultsPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();
  const { profile, refresh } = useGuest();
  const summary = session?.summary;

  useEffect(() => {
    if (summary) Sfx.results();
  }, [summary]);

  if (!summary) {
    return (
      <ScreenShell confetti={10}>
        <div className="flex flex-1 flex-col items-center justify-center gap-4">
          <p className="font-display text-xl font-bold text-white text-outline">No results yet</p>
          <Link to="/">
            <ChunkyButton>Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const winner = summary.finalStandings[0];
  const myCoins =
    profile && summary.coinsAwarded[profile.id]
      ? summary.coinsAwarded[profile.id]
      : Object.values(summary.coinsAwarded)[0] || 0;

  return (
    <ScreenShell confetti={48} intensity="full">
      <div className="flex flex-1 flex-col items-center px-4 py-8">
        <div className="panel-arcade relative w-full max-w-lg p-6 text-center sm:p-8">
          <h2 className="font-display text-4xl font-bold text-mayhem-navy">Results</h2>
          <div className="my-4 flex justify-center">
            <Stickman color={PLAYER_COLORS[0]} pose="cheer" size={110} showCrown />
          </div>
          <p className="font-display text-2xl font-bold text-mayhem-purple">
            {winner?.displayName || 'Winner'} wins!
          </p>
          <p className="mt-1 inline-flex items-center gap-1 rounded-full border-[3px] border-black bg-mayhem-yellow px-3 py-1 font-bold text-mayhem-navy shadow-chunky-sm">
            +{myCoins} coins
          </p>

          <ol className="mt-6 space-y-2 text-left">
            {summary.finalStandings.map((s, i) => (
              <li
                key={s.guestId}
                className="flex items-center justify-between rounded-xl border-[3px] border-black bg-white px-4 py-2 shadow-chunky-sm"
                style={{
                  background:
                    i === 0
                      ? 'linear-gradient(90deg, #FFE86A 0%, #fff 60%)'
                      : undefined,
                }}
              >
                <span className="font-display font-bold text-mayhem-navy">
                  #{s.place} {s.displayName}
                </span>
                <span className="font-bold text-mayhem-navy/70">{s.score} pts</span>
              </li>
            ))}
          </ol>

          {summary.rounds.length > 1 && (
            <div className="mt-4 rounded-2xl border-[3px] border-black/10 bg-mayhem-navy/5 p-3 text-left text-sm font-bold text-mayhem-navy">
              {summary.rounds.map((r) => (
                <div key={r.roundIndex}>
                  R{r.roundIndex + 1} {r.gameId}: {r.placements[0]?.displayName}
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ChunkyButton
              variant="green"
              size="lg"
              onClick={() => {
                void refresh();
                if (session?.playMode === 'offline') {
                  matchBridge.offline?.rematch();
                  patchSession({ summary: undefined });
                  navigate('/lobby');
                } else {
                  matchBridge.online?.sendRematch();
                  patchSession({ summary: undefined });
                  navigate('/lobby');
                }
              }}
            >
              Rematch
            </ChunkyButton>
            <Link to="/">
              <ChunkyButton
                variant="white"
                size="lg"
                onClick={() => {
                  void matchBridge.online?.leave();
                  matchBridge.offline?.stop();
                  matchBridge.online = null;
                  matchBridge.offline = null;
                }}
              >
                Home
              </ChunkyButton>
            </Link>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
