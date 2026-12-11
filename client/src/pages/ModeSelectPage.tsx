import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_IDS, GAME_META, type GameId } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import { useMatch } from '../state/MatchContext';
import { getDailyChallenge } from '../lib/api';

export default function ModeSelectPage() {
  const navigate = useNavigate();
  const { session, setSession, patchSession } = useMatch();
  const [tab, setTab] = useState<'quick' | 'tournament'>('quick');
  const [gameId, setGameId] = useState<GameId>('hex_fall');
  const [rounds, setRounds] = useState<3 | 5>(3);
  const [games, setGames] = useState<GameId[]>(['hex_fall', 'bumper_brawl', 'hideout']);
  const [busy, setBusy] = useState(false);

  if (!session) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 items-center justify-center p-8">
          <Link to="/">
            <ChunkyButton>Go Home</ChunkyButton>
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const setTournamentRoundGame = (index: number, id: GameId) => {
    setGames((prev) => {
      const next = [...prev];
      next[index] = id;
      return next;
    });
  };

  const changeRounds = (r: 3 | 5) => {
    setRounds(r);
    setGames((prev) => {
      const next = [...prev];
      while (next.length < r) next.push(GAME_IDS[next.length % GAME_IDS.length]);
      return next.slice(0, r);
    });
  };

  const start = () => {
    if (tab === 'quick') {
      setSession({
        ...session,
        matchMode: 'quick',
        gameId,
        tournament: undefined,
      });
    } else {
      setSession({
        ...session,
        matchMode: 'tournament',
        gameId: undefined,
        tournament: { rounds, games },
      });
    }
    navigate('/lobby');
  };

  const playDaily = async () => {
    setBusy(true);
    try {
      const daily = await getDailyChallenge();
      setSession({
        ...session,
        matchMode: 'quick',
        gameId: daily.gameId,
        tournament: undefined,
      });
      patchSession({ gameId: daily.gameId });
      navigate('/lobby');
    } catch {
      setGameId('hex_fall');
      setSession({
        ...session,
        matchMode: 'quick',
        gameId: 'hex_fall',
      });
      navigate('/lobby');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScreenShell confetti={16}>
      <div className="flex flex-1 flex-col items-center px-4 py-8">
        <div className="panel-arcade relative w-full max-w-2xl p-6 sm:p-8">
          <h2 className="mb-4 font-display text-3xl font-bold text-mayhem-navy">Choose Mode</h2>

          <div className="mb-6 flex flex-wrap gap-2">
            <ChunkyButton
              variant={tab === 'quick' ? 'blue' : 'white'}
              onClick={() => setTab('quick')}
            >
              Quick Match
            </ChunkyButton>
            <ChunkyButton
              variant={tab === 'tournament' ? 'purple' : 'white'}
              onClick={() => setTab('tournament')}
            >
              Tournament
            </ChunkyButton>
          </div>

          {tab === 'quick' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {GAME_IDS.map((id) => (
                <button
                  key={id}
                  onClick={() => setGameId(id)}
                  className={`rounded-2xl border-[3.5px] border-black p-4 text-left shadow-chunky-sm transition duration-150 ${
                    gameId === id
                      ? 'ring-4 ring-mayhem-yellow ring-offset-2'
                      : 'opacity-90 hover:-translate-y-0.5 hover:brightness-105'
                  }`}
                  style={{
                    background: GAME_META[id].color,
                    color: id === 'body_swap' ? '#111' : '#fff',
                  }}
                >
                  <div className="font-display text-xl font-bold drop-shadow-sm">
                    {GAME_META[id].name}
                  </div>
                  <div className="mt-1 text-sm font-semibold opacity-90">
                    {GAME_META[id].description}
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex gap-2">
                <ChunkyButton
                  variant={rounds === 3 ? 'yellow' : 'white'}
                  onClick={() => changeRounds(3)}
                >
                  3 Rounds
                </ChunkyButton>
                <ChunkyButton
                  variant={rounds === 5 ? 'yellow' : 'white'}
                  onClick={() => changeRounds(5)}
                >
                  5 Rounds
                </ChunkyButton>
              </div>
              {games.map((g, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-20 font-display font-bold text-mayhem-navy">
                    Round {i + 1}
                  </span>
                  <select
                    className="flex-1 rounded-xl border-[3px] border-black bg-white px-3 py-2 font-bold outline-none focus:ring-4 focus:ring-mayhem-purple/30"
                    value={g}
                    onChange={(e) => setTournamentRoundGame(i, e.target.value as GameId)}
                  >
                    {GAME_IDS.map((id) => (
                      <option key={id} value={id}>
                        {GAME_META[id].name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <ChunkyButton variant="green" size="lg" onClick={start}>
              Enter Lobby
            </ChunkyButton>
            {tab === 'quick' && (
              <ChunkyButton
                variant="navy"
                size="lg"
                disabled={busy}
                onClick={() => void playDaily()}
              >
                Daily Challenge
              </ChunkyButton>
            )}
            <Link to={session.playMode === 'online' ? '/online' : '/offline'}>
              <ChunkyButton variant="white" size="lg">
                ← Back
              </ChunkyButton>
            </Link>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
