import { Link, useNavigate } from 'react-router-dom';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import { IconController } from '../components/ui/Icons';
import { useMatch } from '../state/MatchContext';

export default function OfflinePage() {
  const navigate = useNavigate();
  const { setSession } = useMatch();

  return (
    <ScreenShell confetti={18}>
      <div className="flex flex-1 flex-col items-center px-4 py-8">
        <div className="panel-arcade relative w-full max-w-lg p-6 sm:p-8">
          <div className="mb-1 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-black bg-mayhem-purple text-white shadow-chunky-sm">
              <IconController size={26} />
            </span>
            <h2 className="font-display text-3xl font-bold text-mayhem-navy">Offline Play</h2>
          </div>
          <p className="mb-4 font-semibold text-mayhem-navy/70">
            Same-device multiplayer. Up to 4 players on one keyboard.
          </p>
          <ul className="mb-6 space-y-2 rounded-2xl border-[3px] border-black/10 bg-mayhem-navy/5 p-4 text-sm font-bold text-mayhem-navy">
            <li className="flex justify-between gap-2">
              <span className="text-mayhem-blue">P1</span>
              <span>WASD + Space / F</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-mayhem-purple">P2</span>
              <span>Arrows + Enter / RShift</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-mayhem-green">P3</span>
              <span>IJKL + U / O</span>
            </li>
            <li className="flex justify-between gap-2">
              <span className="text-mayhem-red">P4</span>
              <span>Numpad 8456 + 0 / 1</span>
            </li>
          </ul>

          <ChunkyButton
            variant="purple"
            size="lg"
            className="w-full"
            onClick={() => {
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

          <div className="mt-6">
            <Link to="/">
              <ChunkyButton variant="white" size="md">
                ← Back
              </ChunkyButton>
            </Link>
          </div>
        </div>
      </div>
    </ScreenShell>
  );
}
