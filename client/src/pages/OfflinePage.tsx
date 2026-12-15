import { useNavigate } from 'react-router-dom';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import BackButton from '../components/ui/BackButton';
import SetupLogo from '../components/ui/SetupLogo';
import BurstAccent from '../components/ui/BurstAccent';
import { useMatch } from '../state/MatchContext';
import { Sfx } from '../game/sfx';

const CONTROLS = [
  { label: 'P1', color: '#0084FF', keys: 'WASD + Space / F' },
  { label: 'P2', color: '#8E2DE2', keys: 'Arrows + Enter / RShift' },
  { label: 'P3', color: '#2ECC71', keys: 'IJKL + U / O' },
  { label: 'P4', color: '#FF3B3B', keys: 'Numpad 8456 + 0 / 1' },
];

export default function OfflinePage() {
  const navigate = useNavigate();
  const { setSession } = useMatch();

  return (
    <ScreenShell confetti={18} intensity="soft">
      <div className="relative flex flex-1 flex-col items-center px-4 pb-10 pt-6 sm:px-8">
        <BackButton to="/" />

        <div className="mb-2 mt-1 flex animate-panel-in flex-col items-center">
          <SetupLogo />
          <h2 className="mt-4 font-display text-[1.65rem] font-bold tracking-wide text-white text-outline sm:text-3xl">
            Offline Play
          </h2>
          <p className="mt-2 max-w-md text-center text-sm font-bold text-white/90 text-outline sm:text-base">
            Same-device multiplayer — phones use an on-screen stick for P1; keyboards still drive all seats.
          </p>
        </div>

        <div className="mt-6 grid w-full max-w-lg grid-cols-1 gap-3 sm:grid-cols-2">
          {CONTROLS.map((c, i) => (
            <div
              key={c.label}
              style={{ animationDelay: `${0.05 + i * 0.06}s` }}
              className="animate-btn-pop relative min-h-[56px] overflow-hidden rounded-[22px] border-[4px] border-black shadow-[0_6px_0_0_rgba(0,0,0,0.28)]"
            >
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(160deg, ${c.color} 0%, #162A6B 130%)`,
                }}
              />
              <div className="pointer-events-none absolute inset-x-3 top-2 h-[42%] rounded-[14px] bg-gradient-to-b from-white/35 to-transparent" />
              <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3">
                <span className="font-display text-2xl font-bold text-white text-outline">
                  {c.label}
                </span>
                <span className="text-right text-sm font-bold leading-snug text-white text-outline sm:text-base">
                  {c.label === 'P1' ? `${c.keys} · Touch stick` : c.keys}
                </span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-8 flex w-full max-w-lg items-center justify-center gap-2 sm:gap-3">
          <BurstAccent side="left" />
          <ChunkyButton
            variant="yellow"
            size="xl"
            className="min-w-[200px] flex-1 sm:flex-none"
            onClick={() => {
              Sfx.click();
              setSession({
                playMode: 'offline',
                matchMode: 'quick',
                playerCount: 1,
                isHost: true,
              });
              navigate('/mode');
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
