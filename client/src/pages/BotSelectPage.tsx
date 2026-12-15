import { useEffect, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import ChunkyButton from '../components/ui/ChunkyButton';
import { HumansOnlyArt, WithBotsArt } from '../components/setup/BotArt';
import { useMatch } from '../state/MatchContext';
import { Sfx } from '../game/sfx';

/**
 * Arcade MAYHEM cards: Play With Bots vs Play Without Bots.
 * Shown after player count 1–3 (4 humans skips this screen).
 */
export default function BotSelectPage() {
  const navigate = useNavigate();
  const { session, patchSession } = useMatch();

  useEffect(() => {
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

  const humans = session.playerCount ?? 2;
  const botsIfFill = Math.max(0, 4 - humans);

  const choose = (fillWithBots: boolean) => {
    Sfx.click();
    patchSession({ fillWithBots });
    navigate('/games');
  };

  return (
    <ScreenShell confetti={14} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-6 sm:px-8">
        <BackButton to="/players" />

        <div className="mb-1 mt-1 flex animate-panel-in flex-col items-center px-10">
          <SetupLogo />
          <h2 className="mt-4 text-center font-display text-[1.45rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
            Fill the Lobby
          </h2>
          <p className="mt-2 max-w-md text-center text-sm font-bold text-white/90 text-outline sm:text-base">
            {humans} human{humans === 1 ? '' : 's'} ready — add AI rivals or keep it local.
          </p>
        </div>

        <div className="mt-7 grid w-full max-w-[720px] grid-cols-1 gap-5 sm:mt-8 sm:grid-cols-2 sm:gap-7">
          <BotCard
            tone="green"
            title="Play With Bots"
            subtitle={`+${botsIfFill} AI · 4 total`}
            delay="0.05s"
            featured
            badge="4 PLAYERS"
            onClick={() => choose(true)}
          >
            <WithBotsArt
              humans={humans}
              className="h-[130px] w-[180px] sm:h-[160px] sm:w-[200px]"
            />
          </BotCard>

          <BotCard
            tone="blue"
            title="Play Without Bots"
            subtitle={`${humans} human${humans === 1 ? '' : 's'} only`}
            delay="0.14s"
            onClick={() => choose(false)}
          >
            <HumansOnlyArt
              humans={humans}
              className="h-[130px] w-[180px] sm:h-[160px] sm:w-[200px]"
            />
          </BotCard>
        </div>
      </div>
    </ScreenShell>
  );
}

function BotCard({
  tone,
  title,
  subtitle,
  children,
  onClick,
  delay,
  featured = false,
  badge,
}: {
  tone: 'green' | 'blue';
  title: string;
  subtitle: string;
  children: ReactNode;
  onClick: () => void;
  delay: string;
  featured?: boolean;
  badge?: string;
}) {
  const gradient =
    tone === 'green'
      ? 'from-[#3DDC6A] via-[#2ECC71] to-[#1FA84A]'
      : 'from-[#4DC8FF] via-[#1AA8FF] to-[#0070E0]';
  const depth = tone === 'green' ? 'bg-[#0A7A22]' : 'bg-[#0057B0]';

  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: delay }}
      className={`group relative flex min-h-[300px] animate-btn-pop flex-col rounded-[30px] sm:min-h-[360px] ${
        featured ? 'mode-card-featured' : ''
      }`}
    >
      <span
        className={`pointer-events-none absolute inset-x-0 bottom-0 top-3 rounded-[30px] border-[4px] border-black ${depth}`}
        aria-hidden
      />
      <span
        className={`relative z-10 flex min-h-[300px] flex-1 flex-col overflow-hidden rounded-[30px] border-[4px] border-black bg-gradient-to-b ${gradient} shadow-[0_8px_0_0_rgba(0,0,0,0.28)] transition duration-200 group-hover:-translate-y-1.5 group-hover:brightness-105 group-active:translate-y-1 group-active:shadow-[0_3px_0_0_rgba(0,0,0,0.28)] sm:min-h-[360px]`}
      >
        <span className="pointer-events-none absolute inset-x-3 top-3 h-[42%] rounded-[24px] bg-gradient-to-b from-white/45 to-transparent" />
        <span className="pointer-events-none absolute inset-[5px] rounded-[24px] border-[2px] border-white/25" />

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

        {badge && (
          <span className="absolute right-4 top-4 z-20 rounded-lg border-[3px] border-black bg-[#FF8C00] px-2.5 py-1 font-display text-xs font-bold uppercase tracking-wide text-white text-outline shadow-[0_3px_0_0_rgba(0,0,0,0.35)] sm:text-sm">
            {badge}
          </span>
        )}

        <div className="relative z-10 flex flex-1 items-center justify-center px-4 pt-6">
          {children}
        </div>
        <div className="relative z-10 px-4 pb-7 text-center">
          <div className="font-display text-[1.55rem] font-bold uppercase leading-none tracking-wide text-white text-outline sm:text-[1.85rem]">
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
    <svg
      width="18"
      height="72"
      viewBox="0 0 18 72"
      aria-hidden
      className="text-white drop-shadow-[0_1px_0_#111]"
    >
      <path d="M14 8 L4 14" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M16 28 L2 34" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M14 48 L4 54" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  );
}
