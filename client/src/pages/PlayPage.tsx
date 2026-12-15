import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GAME_META, type GameStateSnapshot, type MatchSummary, type RoundResult } from '@mayhem/shared';
import ChunkyButton from '../components/ui/ChunkyButton';
import ArcadeBackground from '../components/ui/ArcadeBackground';
import VolumeControls from '../components/ui/VolumeControls';
import HexFallHud from '../components/game/HexFallHud';
import BodySwapHud from '../components/game/BodySwapHud';
import PrisonEscapeHud from '../components/game/PrisonEscapeHud';
import BumperHud from '../components/game/BumperHud';
import KingOfTheHillHud from '../components/game/KingOfTheHillHud';
import MatchOverlay, { type IntermissionStanding } from '../components/game/MatchOverlay';
import TouchControls from '../components/game/TouchControls';
import HexFall3D from '../game/hexfall3d/HexFall3D';
import PhaserGame from '../game/PhaserGame';
import { AudioSettings, Sfx } from '../game/sfx';
import { useKeyboardInput, useKeySet } from '../hooks/useKeyboardInput';
import { usePreferTouchControls } from '../hooks/usePreferTouchControls';
import { useMatch } from '../state/MatchContext';
import { matchBridge } from './LobbyPage';

type Toast = { id: number; text: string; color?: string };

export default function PlayPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();
  const preferTouch = usePreferTouchControls();
  const [forceTouch, setForceTouch] = useState(false);
  const showTouch = preferTouch || forceTouch;
  const [state, setState] = useState<GameStateSnapshot | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [goFlash, setGoFlash] = useState(false);
  const [roundBanner, setRoundBanner] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [winnerName, setWinnerName] = useState<string | null>(null);
  const [winnerColor, setWinnerColor] = useState<string | undefined>();
  const [ending, setEnding] = useState(false);
  const [intermission, setIntermission] = useState(false);
  const [intermissionStandings, setIntermissionStandings] = useState<IntermissionStanding[]>([]);
  const [intermissionRoundLabel, setIntermissionRoundLabel] = useState('');
  const totalsRef = useRef<Map<string, { displayName: string; score: number }>>(new Map());
  // Retain module held-key Set for the whole match (survives Strict Mode remounts).
  // Offline + online: same singleton polled every sim tick / Phaser frame.
  useKeySet(true);
  const toastId = useRef(0);
  const aliveRef = useRef<Map<string, boolean>>(new Map());
  const pendingSummary = useRef<MatchSummary | null>(null);
  const lastCountdown = useRef<number | null>(null);
  const stateRef = useRef<GameStateSnapshot | null>(null);
  const winnerNameRef = useRef<string | null>(null);
  const resultsTimer = useRef<number | null>(null);

  const localIds = useMemo(() => {
    if (session?.playMode === 'offline') {
      return ['p1', 'p2', 'p3', 'p4'];
    }
    return matchBridge.sessionId ? [matchBridge.sessionId] : [];
  }, [session?.playMode]);

  const activeGameId = state?.gameId ?? session?.gameId;
  const isHexFall = activeGameId === 'hex_fall';
  const isBodySwap = activeGameId === 'body_swap';
  const isPrisonEscape = activeGameId === 'prison_escape';
  const isBumper = activeGameId === 'bumper_brawl';
  const isKoth = activeGameId === 'king_of_the_hill';
  const isArcadeHud = isHexFall || isBodySwap || isPrisonEscape || isBumper || isKoth;

  const pushToast = (text: string, color?: string) => {
    const id = ++toastId.current;
    setToasts((prev) => [...prev.slice(-3), { id, text, color }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 2200);
  };

  useEffect(() => {
    AudioSettings.unlock();
  }, []);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    winnerNameRef.current = winnerName;
  }, [winnerName]);

  useEffect(() => {
    const online = matchBridge.online;
    const offline = matchBridge.offline;

    if (!online && !offline) {
      navigate('/lobby');
      return;
    }

    const finishToResults = (summary: MatchSummary) => {
      if (pendingSummary.current) return; // already celebrating
      pendingSummary.current = summary;
      setIntermission(false);
      setEnding(true);
      Sfx.matchEnd();
      const top = summary.finalStandings[0];
      if (top) {
        setWinnerName(top.displayName);
        const fromState = stateRef.current?.players.find((p) => p.guestId === top.guestId);
        setWinnerColor(fromState?.color);
        Sfx.winner();
      }
      if (resultsTimer.current != null) window.clearTimeout(resultsTimer.current);
      resultsTimer.current = window.setTimeout(() => {
        resultsTimer.current = null;
        patchSession({ summary });
        Sfx.results();
        navigate('/results');
      }, 2200);
    };

    const playHandlers = {
      onState: (s: GameStateSnapshot) => {
        for (const p of s.players) {
          const was = aliveRef.current.get(p.id);
          if (was === true && !p.alive) {
            pushToast(`${p.displayName} eliminated!`, p.color);
            Sfx.eliminate();
          }
          aliveRef.current.set(p.id, p.alive);
        }
        setState(s);
      },
      onCountdown: (n: number) => {
        if (n > 0) {
          setCountdown(n);
          setGoFlash(false);
          if (lastCountdown.current !== n) {
            Sfx.countdown(n);
            lastCountdown.current = n;
          }
        } else {
          setCountdown(null);
          setGoFlash(true);
          Sfx.countdown(0);
          Sfx.matchStart();
          lastCountdown.current = 0;
          window.setTimeout(() => setGoFlash(false), 700);
        }
      },
      onRoundStart: (gameId: string, roundIndex: number) => {
        aliveRef.current.clear();
        setWinnerName(null);
        setEnding(false);
        setIntermission(false);
        if (roundIndex === 0) totalsRef.current.clear();
        pendingSummary.current = null;
        if (resultsTimer.current != null) {
          window.clearTimeout(resultsTimer.current);
          resultsTimer.current = null;
        }
        const totalRounds = session?.tournament?.rounds;
        const label =
          totalRounds && totalRounds > 1
            ? `Round ${roundIndex + 1}/${totalRounds}`
            : `Round ${roundIndex + 1}`;
        const meta = GAME_META[gameId as keyof typeof GAME_META];
        setRoundBanner(`${label}: ${(meta?.shortName || gameId).toUpperCase()}`);
        setTimeout(() => setRoundBanner(''), 2000);
      },
      onRoundEnd: (result: RoundResult) => {
        const first = result.placements[0];
        setRoundBanner(`Round over — 1st: ${first?.displayName || '?'}`);
        if (first) pushToast(`${first.displayName} takes the round!`, '#FFD200');

        for (const p of result.placements) {
          const prev = totalsRef.current.get(p.guestId);
          totalsRef.current.set(p.guestId, {
            displayName: p.displayName,
            score: (prev?.score || 0) + p.points,
          });
        }

        const totalRounds = session?.tournament?.rounds ?? 1;
        const moreRounds =
          session?.matchMode === 'tournament' && result.roundIndex + 1 < totalRounds;

        if (moreRounds) {
          const offlineStandings = matchBridge.offline?.getTournamentStandings();
          const standings: IntermissionStanding[] =
            offlineStandings?.map((s) => ({
              guestId: s.guestId,
              displayName: s.displayName,
              color: s.color,
              score: s.score,
            })) ||
            Array.from(totalsRef.current.entries())
              .map(([guestId, v]) => {
                const fromState = stateRef.current?.players.find((p) => p.guestId === guestId);
                return {
                  guestId,
                  displayName: v.displayName,
                  color: fromState?.color || '#0095FF',
                  score: v.score,
                };
              })
              .sort((a, b) => b.score - a.score);

          const meta = GAME_META[result.gameId];
          setIntermissionRoundLabel(
            `R${result.roundIndex + 1} · ${meta?.shortName || result.gameId}`
          );
          setIntermissionStandings(standings);
          setIntermission(true);
        }
      },
      onMatchEnd: finishToResults,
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
  }, [navigate, patchSession, session?.playMode, session?.matchMode, session?.tournament?.rounds]);

  const handleContinue = () => {
    Sfx.click();
    setIntermission(false);
    setRoundBanner('');
    if (session?.playMode === 'offline') {
      matchBridge.offline?.continueAfterRound();
    } else {
      matchBridge.online?.sendContinueRound();
    }
  };

  // Online (dormant UI): poll held Set every TICK_MS → continuous move.
  useKeyboardInput(
    (input) => {
      matchBridge.online?.sendInput(input);
    },
    session?.playMode === 'online'
  );

  // Body Swap fail feedback — Space/Enter/U/Numpad0 while on cooldown
  useEffect(() => {
    if (!isBodySwap || !state) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const actionKeys = new Set(['Space', 'KeyE', 'Enter', 'KeyU', 'Numpad0']);
      if (!actionKeys.has(e.code)) return;
      const locals =
        session?.playMode === 'offline'
          ? state.players.filter((p) => localIds.includes(p.id))
          : state.players.filter((p) => localIds.includes(p.id));
      for (const p of locals) {
        if (!p.alive) continue;
        if ((p.cooldown ?? 0) > 0.05) {
          Sfx.swapFail();
          pushToast('Swap recharging…', '#FF6B6B');
          return;
        }
        const others = state.players.filter((o) => o.alive && o.id !== p.id);
        if (others.length === 0) {
          Sfx.swapFail();
          pushToast('No swap target!', '#FF6B6B');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isBodySwap, state, localIds, session?.playMode]);

  if (!session) {
    return (
      <div className="relative flex min-h-full min-h-[100dvh] items-center justify-center overflow-hidden safe-pad">
        <ArcadeBackground intensity="soft" />
        <Link to="/" className="relative z-10">
          <ChunkyButton>Home</ChunkyButton>
        </Link>
      </div>
    );
  }

  const hintText = showTouch
    ? isHexFall
      ? 'Touch: stick moves P1 · bots / other seats use AI or keyboard'
      : 'Touch: stick = move (P1) · red = action'
    : session.playMode === 'offline'
      ? isBumper
        ? 'Steer ←→ · Accel/Reverse ↑↓ · Brake Space/Enter'
        : isKoth
          ? 'P1 WASD+Space dash · P2 Arrows+Enter · Hold the hill!'
          : isPrisonEscape
            ? 'P1 WASD+Space · P2 Arrows+Enter · Interact picks/inserts keys'
            : 'P1 WASD+Space · P2 Arrows+Enter · P3 IJKL+U · P4 Numpad'
      : isBumper
        ? 'Steer: A/D or ←→ · Accel/Reverse: W/S · Brake: Space / E'
        : isKoth
          ? 'Move: WASD / Arrows · Dash/Bump: Space / E'
          : isPrisonEscape
            ? 'Move: WASD / Arrows · Interact (keys/vault): Space / E'
            : 'Move: WASD / Arrows · Action: Space / E';

  return (
    <div className="relative flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden safe-pad-y">
      <ArcadeBackground intensity="soft" />

      <div className="relative z-10 flex shrink-0 items-start justify-between gap-2 px-2 pt-1 sm:px-3">
        {!isArcadeHud ? (
          <h2 className="mayhem-logo-text font-display text-xl font-bold leading-none tracking-tight sm:text-2xl">
            MAYHEM
          </h2>
        ) : (
          <div className="min-w-0 flex-1" />
        )}
        <div className="flex flex-col items-end gap-1.5">
          {!preferTouch && (
            <button
              type="button"
              className="hit-target rounded-xl border-[3px] border-black bg-[#2A0B5C]/90 px-3 py-1.5 font-display text-[11px] font-bold uppercase text-white text-outline shadow-chunky-sm active:translate-y-0.5"
              onClick={() => setForceTouch((v) => !v)}
            >
              {forceTouch ? 'Hide pad' : 'Touch pad'}
            </button>
          )}
          <VolumeControls compact className="max-w-[148px] sm:max-w-none" />
        </div>
      </div>

      <div className="relative z-10 flex min-h-0 flex-1 flex-col px-1.5 pb-1 sm:px-3 sm:pb-2">
        <div
          className={`relative mx-auto min-h-0 w-full flex-1 overflow-hidden ${
            isArcadeHud ? 'max-w-5xl' : 'max-w-4xl'
          }`}
        >
          {/* Playfield fills remaining viewport — portrait + landscape */}
          <div className="relative h-full min-h-[220px] w-full sm:min-h-[280px]">
            {isHexFall ? (
              <HexFall3D
                state={state}
                localPlayerIds={localIds}
                overviewCamera={session.playMode === 'offline'}
              />
            ) : (
              <PhaserGame state={state} localPlayerIds={localIds} />
            )}
            {isHexFall && state && <HexFallHud state={state} />}
            {isBodySwap && state && <BodySwapHud state={state} localPlayerIds={localIds} />}
            {isPrisonEscape && state && (
              <PrisonEscapeHud state={state} localPlayerIds={localIds} />
            )}
            {isBumper && state && <BumperHud state={state} />}
            {isKoth && state && <KingOfTheHillHud state={state} />}
            <MatchOverlay
              countdown={countdown}
              toasts={toasts}
              winnerName={winnerName}
              winnerColor={winnerColor}
              ending={ending}
              goFlash={goFlash}
              intermission={intermission}
              intermissionStandings={intermissionStandings}
              intermissionRoundLabel={intermissionRoundLabel}
              onContinue={handleContinue}
            />
            {showTouch && !intermission && !ending && (
              <TouchControls gameId={activeGameId} force={forceTouch} />
            )}
          </div>
          {roundBanner && !isArcadeHud && (
            <div className="pointer-events-none absolute left-0 right-0 top-3 z-30 flex justify-center px-2">
              <span className="animate-panel-in rounded-xl border-[3.5px] border-black bg-mayhem-yellow px-3 py-1.5 text-center font-display text-base font-bold text-black shadow-chunky sm:px-4 sm:py-2 sm:text-lg">
                {roundBanner}
              </span>
            </div>
          )}
        </div>
      </div>

      <p className="relative z-10 shrink-0 px-3 pb-[max(0.35rem,env(safe-area-inset-bottom))] text-center text-[11px] font-bold leading-snug text-white text-outline sm:mt-1 sm:text-sm">
        {hintText}
      </p>
    </div>
  );
}
