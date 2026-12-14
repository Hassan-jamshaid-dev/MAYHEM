import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import { QuickMatchArt, TournamentArt } from '../components/setup/ModeArt';
import { useMatch } from '../state/MatchContext';

export default function ModeSelectPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();

  useEffect(() => {
    if (session?.playMode === 'online' && session.roomCode && !session.isHost) {
      navigate('/lobby', { replace: true });
    }
  }, [session, navigate]);

  if (!session) {
    return (
      <ScreenShell confetti={8}>
        <div className="flex flex-1 items-center justify-center p-8">
          <Link to="/" className="font-display text-xl font-bold text-white text-outline">
            Go Home
          </Link>
        </div>
      </ScreenShell>
    );
  }

  const backTo = session.playMode === 'online' ? '/online' : '/offline';

  const pickMode = (mode: 'quick' | 'tournament') => {
    patchSession({
      matchMode: mode,
      gameId: mode === 'quick' ? session.gameId || 'hex_fall' : undefined,
      tournament:
        mode === 'tournament'
          ? session.tournament || {
              rounds: 3,
              games: ['hex_fall', 'bumper_brawl', 'prison_escape'],
            }
          : undefined,
    });
    if (session.playMode === 'offline') {
      navigate('/players');
    } else {
      navigate('/games');
    }
  };

  return (
    <ScreenShell confetti={14} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-4 pb-10 pt-6 sm:px-8">
        <BackButton to={backTo} />

        <div className="mb-1 mt-1 flex animate-panel-in flex-col items-center">
          <SetupLogo />
          <h2 className="mt-4 font-display text-[1.65rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
            Choose Mode
          </h2>
        </div>

        <div className="mt-7 grid w-full max-w-[720px] grid-cols-1 gap-5 sm:mt-8 sm:grid-cols-2 sm:gap-7">
          <ModeCard
            tone="blue"
            title="Quick Match"
            subtitle="1 game • 120s"
            delay="0.05s"
            featured
            onClick={() => pickMode('quick')}
          >
            <QuickMatchArt className="h-[150px] w-[150px] sm:h-[180px] sm:w-[180px]" />
          </ModeCard>

          <ModeCard
            tone="purple"
            title="Tournament"
            subtitle="3 or 5 games"
            delay="0.14s"
            onClick={() => pickMode('tournament')}
          >
            <TournamentArt className="h-[150px] w-[150px] sm:h-[180px] sm:w-[180px]" />
          </ModeCard>
        </div>
      </div>
    </ScreenShell>
  );
}

function ModeCard({
  tone,
  title,
  subtitle,
  children,
  onClick,
  delay,
  featured = false,
}: {
  tone: 'blue' | 'purple';
  title: string;
  subtitle: string;
  children: ReactNode;
  onClick: () => void;
  delay: string;
  featured?: boolean;
}) {
  const gradient =
    tone === 'blue'
      ? 'from-[#4DC8FF] via-[#1AA8FF] to-[#0070E0]'
      : 'from-[#C06BFF] via-[#9B3DFF] to-[#6B1FD4]';
  const depth =
    tone === 'blue' ? 'bg-[#0057B0]' : 'bg-[#4A1498]';

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: delay }}
      className={`group relative animate-btn-pop flex min-h-[300px] flex-col rounded-[30px] sm:min-h-[360px] ${
        featured ? 'mode-card-featured' : ''
      }`}
    >
      {/* 3D depth slab */}
      <span
        className={`pointer-events-none absolute inset-x-0 bottom-0 top-3 rounded-[30px] border-[4px] border-black ${depth}`}
        aria-hidden
      />

      {/* face */}
      <span
        className={`relative z-10 flex min-h-[300px] flex-1 flex-col overflow-hidden rounded-[30px] border-[4px] border-black bg-gradient-to-b ${gradient} shadow-[0_8px_0_0_rgba(0,0,0,0.28)] transition duration-200 group-hover:-translate-y-1.5 group-hover:brightness-105 group-active:translate-y-1 group-active:shadow-[0_3px_0_0_rgba(0,0,0,0.28)] sm:min-h-[360px]`}
      >
        {/* glossy top sheen */}
        <span className="pointer-events-none absolute inset-x-3 top-3 h-[42%] rounded-[24px] bg-gradient-to-b from-white/45 to-transparent" />
        {/* inner rim highlight */}
        <span className="pointer-events-none absolute inset-[5px] rounded-[24px] border-[2px] border-white/25" />

        {/* selection motion lines (featured / hover) */}
        <span className="pointer-events-none absolute -left-1 top-[28%] opacity-0 transition group-hover:opacity-100">
          <MotionTicks />
        </span>
        <span className="pointer-events-none absolute -right-1 top-[28%] rotate-180 opacity-0 transition group-hover:opacity-100">
          <MotionTicks />
        </span>
        {featured && (
          <>
            <span className="pointer-events-none absolute -left-1 top-[28%] opacity-70 sm:opacity-90">
              <MotionTicks />
            </span>
            <span className="pointer-events-none absolute -right-1 top-[28%] rotate-180 opacity-70 sm:opacity-90">
              <MotionTicks />
            </span>
          </>
        )}

        <div className="relative z-10 flex flex-1 items-center justify-center px-4 pt-6">
          {children}
        </div>

        <div className="relative z-10 px-4 pb-7 text-center">
          <div className="font-display text-[1.7rem] font-bold uppercase leading-none tracking-wide text-white text-outline sm:text-[2rem]">
            {title}
          </div>
          <div className="mt-2 font-display text-base font-bold text-white/95 text-outline sm:text-lg">
            {subtitle}
          </div>
        </div>
      </span>
    </button>
  );
}

function MotionTicks() {
  return (
    <svg width="18" height="72" viewBox="0 0 18 72" aria-hidden className="text-white drop-shadow-[0_1px_0_#111]">
      <path d="M14 8 L4 14" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M16 28 L2 34" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M14 48 L4 54" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
