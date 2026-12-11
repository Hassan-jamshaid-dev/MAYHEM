import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { GameStateSnapshot, MatchSummary, RoundResult } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ArcadeBackground from '../components/ui/ArcadeBackground';
import PhaserGame from '../game/PhaserGame';
import { useKeyboardInput, useKeySet } from '../hooks/useKeyboardInput';
import { useMatch } from '../state/MatchContext';
import { matchBridge } from './LobbyPage';
import { readOfflineInputs } from '../offline/LocalMatchHost';

export default function PlayPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();
  const [state, setState] = useState<GameStateSnapshot | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [roundBanner, setRoundBanner] = useState('');
  const keys = useKeySet(session?.playMode === 'offline');

  const localIds = useMemo(() => {
    if (session?.playMode === 'offline') {
      return ['p1', 'p2', 'p3', 'p4'];
    }
    return matchBridge.sessionId ? [matchBridge.sessionId] : [];
  }, [session?.playMode]);

  useEffect(() => {
    const online = matchBridge.online;
    const offline = matchBridge.offline;

    if (!online && !offline) {
      navigate('/lobby');
      return;
    }

    const onMatchEnd = (summary: MatchSummary) => {
      patchSession({ summary });
      navigate('/results');
    };

    const playHandlers = {
      onState: (s: GameStateSnapshot) => setState(s),
      onCountdown: (n: number) => setCountdown(n > 0 ? n : null),
      onRoundStart: (gameId: string, roundIndex: number) => {
        setRoundBanner(`Round ${roundIndex + 1}: ${gameId.replace('_', ' ').toUpperCase()}`);
        setTimeout(() => setRoundBanner(''), 2000);
      },
      onRoundEnd: (result: RoundResult) => {
        setRoundBanner(`Round over — 1st: ${result.placements[0]?.displayName || '?'}`);
      },
      onMatchEnd,
    };

    if (online) {
      online.setHandlers(playHandlers);
    }

    if (offline) {
      offline.setHandlers({
        ...playHandlers,
        onLobby: () => undefined,
      });
    }
  }, [navigate, patchSession]);

  useKeyboardInput(
    (input) => {
      matchBridge.online?.sendInput(input);
    },
    session?.playMode === 'online'
  );

  useEffect(() => {
    if (session?.playMode !== 'offline' || !matchBridge.offline) return;
    const id = setInterval(() => {
      const inputs = readOfflineInputs(keys.current);
      for (const [pid, input] of Object.entries(inputs)) {
        matchBridge.offline?.setInput(pid, input);
      }
    }, 50);
    return () => clearInterval(id);
  }, [session?.playMode, keys]);

  if (!session) {
    return (
      <div className="relative flex min-h-full items-center justify-center overflow-hidden">
        <ArcadeBackground intensity="soft" />
        <Link to="/" className="relative z-10">
          <ChunkyButton>Home</ChunkyButton>
        </Link>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-full flex-col overflow-hidden px-3 py-4">
      <ArcadeBackground intensity="soft" />
      <div className="relative z-10 mb-3 flex items-center justify-between gap-2">
        <h2 className="mayhem-logo-text font-display text-2xl font-bold leading-none tracking-tight">
          MAYHEM
        </h2>
        <div className="status-pill px-3 py-1 font-display text-sm font-bold">
          {session.playMode === 'offline' ? 'Offline splits' : 'Online'}
        </div>
      </div>

      <div className="relative z-10 flex-1">
        <PhaserGame state={state} localPlayerIds={localIds} />
        {countdown !== null && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span
              key={countdown}
              className="animate-btn-pop font-display text-8xl font-bold text-white text-outline"
            >
              {countdown}
            </span>
          </div>
        )}
        {roundBanner && (
          <div className="pointer-events-none absolute left-0 right-0 top-4 flex justify-center">
            <span className="animate-panel-in rounded-xl border-[3.5px] border-black bg-mayhem-yellow px-4 py-2 font-display text-lg font-bold text-black shadow-chunky">
              {roundBanner}
            </span>
          </div>
        )}
      </div>

      <p className="relative z-10 mt-3 text-center text-sm font-bold text-white text-outline">
        {session.playMode === 'offline'
          ? 'P1 WASD+Space · P2 Arrows+Enter · P3 IJKL+U · P4 Numpad'
          : 'Move: WASD / Arrows · Action: Space / E'}
      </p>
    </div>
  );
}
