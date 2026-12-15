import React, { createContext, useContext, useMemo, useState } from 'react';
import type { GameId, MatchMode, MatchSummary, PlayMode, TournamentConfig } from '@mayhem/shared';

export interface MatchSession {
  playMode: PlayMode;
  matchMode: MatchMode;
  roomCode?: string;
  gameId?: GameId;
  tournament?: TournamentConfig;
  /** Offline human seats (1–4). */
  playerCount?: number;
  /** When true and playerCount < 4, LocalMatchHost fills roster to 4 with AI bots. */
  fillWithBots?: boolean;
  isHost: boolean;
  publicQueue?: boolean;
  summary?: MatchSummary;
}

interface MatchContextValue {
  session: MatchSession | null;
  setSession: (s: MatchSession | null) => void;
  patchSession: (p: Partial<MatchSession>) => void;
}

const MatchContext = createContext<MatchContextValue | null>(null);

export function MatchProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<MatchSession | null>(null);

  const value = useMemo(
    () => ({
      session,
      setSession,
      patchSession: (p: Partial<MatchSession>) =>
        setSession((prev) => (prev ? { ...prev, ...p } : (p as MatchSession))),
    }),
    [session]
  );

  return <MatchContext.Provider value={value}>{children}</MatchContext.Provider>;
}

export function useMatch() {
  const ctx = useContext(MatchContext);
  if (!ctx) throw new Error('useMatch must be used within MatchProvider');
  return ctx;
}
