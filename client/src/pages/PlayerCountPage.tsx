import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import BurstAccent from '../components/ui/BurstAccent';
import ChunkyButton from '../components/ui/ChunkyButton';
import PlayerSilhouettes from '../components/setup/PlayerSilhouettes';
import { useMatch } from '../state/MatchContext';

const OPTIONS = [1, 2, 3, 4] as const;

export default function PlayerCountPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();
  const selected = session?.playerCount ?? 1;

  useEffect(() => {
    // Offline-only path — online UI removed.
    if (session && session.playMode !== 'offline') {
      navigate('/offline', { replace: true });
    }
  }, [session, navigate]);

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

  return (
    <ScreenShell confetti={12} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-8">
        <BackButton to="/mode" />

        <div className="mb-2 mt-1 flex animate-panel-in flex-col items-center px-10">
          <SetupLogo />
          <h2 className="mt-4 text-center font-display text-[1.45rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
            Number of Players
          </h2>
        </div>

        <div className="mt-6 grid w-full max-w-[400px] grid-cols-2 gap-3.5 sm:mt-8 sm:gap-5">
          {OPTIONS.map((n, i) => {
            const active = selected === n;
            return (
              <button
                key={n}
                type="button"
                onClick={() => patchSession({ playerCount: n })}
                style={{ animationDelay: `${0.05 + i * 0.06}s` }}
                className={`player-count-btn group relative animate-btn-pop flex min-h-[118px] flex-col items-center justify-center gap-0.5 rounded-[26px] border-[4px] border-black bg-gradient-to-b from-[#4B3AFF] to-[#2A1A7A] p-3 shadow-[0_7px_0_0_rgba(0,0,0,0.32)] transition duration-200 active:translate-y-1 active:shadow-[0_2px_0_0_rgba(0,0,0,0.32)] sm:min-h-[148px] [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-1 [@media(hover:hover)_and_(pointer:fine)]:hover:brightness-105 ${
                  active ? 'player-count-btn--active' : ''
                }`}
              >
                {/* depth slab */}
                <span className="pointer-events-none absolute inset-x-0 bottom-0 top-2 -z-10 rounded-[26px] border-[4px] border-black bg-[#1A1050]" />
                <span className="pointer-events-none absolute inset-x-2.5 top-2.5 h-[44%] rounded-[18px] bg-gradient-to-b from-white/35 to-transparent" />
                <span className="pointer-events-none absolute inset-[5px] rounded-[20px] border border-white/20" />

                <div className="relative z-10">
                  <PlayerSilhouettes count={n} />
                </div>
                <span className="relative z-10 font-display text-[2.4rem] font-bold leading-none text-white text-outline sm:text-5xl">
                  {n}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-8 flex w-full max-w-lg items-center justify-center gap-2 pb-2 pt-4 sm:mt-auto sm:gap-3 sm:pt-10">
          <BurstAccent side="left" />
          <ChunkyButton
            variant="yellow"
            size="xl"
            className="min-w-[220px] flex-1 animate-btn-pop sm:flex-none"
            style={{ animationDelay: '0.3s' }}
            onClick={() => {
              const n = selected;
              if (n >= 4) {
                patchSession({ playerCount: n, fillWithBots: false });
                navigate('/games');
              } else if (n === 1) {
                // Solo: always offer bots (fill to 4) or play alone
                patchSession({ playerCount: n });
                navigate('/bots');
              } else {
                // 2 or 3 humans → bot choice screen
                patchSession({ playerCount: n });
                navigate('/bots');
              }
            }}
          >
            Continue
          </ChunkyButton>
          <BurstAccent side="right" />
        </div>
      </div>
    </ScreenShell>
  );
}
