import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import ChunkyButton from '../components/ui/ChunkyButton';
import ScreenShell from '../components/ui/ScreenShell';
import { IconGlobe } from '../components/ui/Icons';
import { useMatch } from '../state/MatchContext';
import { validateRoomCode } from '@mayhem/shared';

export default function OnlinePage() {
  const navigate = useNavigate();
  const { setSession } = useMatch();
  const [code, setCode] = useState('');
  const [error, setError] = useState('');

  const goMode = (opts: { create?: boolean; publicQueue?: boolean; roomCode?: string }) => {
    const isHost = !!opts.create || !!opts.publicQueue;
    setSession({
      playMode: 'online',
      matchMode: 'quick',
      isHost,
      publicQueue: opts.publicQueue,
      roomCode: opts.roomCode,
    });
    // Joiners skip setup — host already configured the room
    if (opts.roomCode && !opts.create) {
      navigate('/lobby');
      return;
    }
    navigate('/mode');
  };

  return (
    <ScreenShell confetti={20}>
      <div className="flex flex-1 flex-col items-center px-4 py-8">
        <div className="panel-arcade relative w-full max-w-lg p-6 sm:p-8">
          <div className="mb-1 flex items-center gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl border-[3px] border-black bg-mayhem-blue text-white shadow-chunky-sm">
              <IconGlobe size={26} />
            </span>
            <h2 className="font-display text-3xl font-bold text-mayhem-navy">Online Play</h2>
          </div>
          <p className="mb-6 font-semibold text-mayhem-navy/70">
            Create a private room, join with a code, or hop into public Quick Match.
          </p>

          <div className="flex flex-col gap-3">
            <ChunkyButton
              variant="blue"
              size="lg"
              className="w-full"
              onClick={() => goMode({ create: true })}
            >
              Create Room
            </ChunkyButton>
            <ChunkyButton
              variant="green"
              size="lg"
              className="w-full"
              onClick={() => goMode({ publicQueue: true })}
            >
              Quick Matchmaking
            </ChunkyButton>

            <div className="mt-2 flex gap-2">
              <input
                className="flex-1 rounded-xl border-[3px] border-black bg-white px-4 py-3 font-display text-lg font-bold uppercase tracking-widest outline-none focus:ring-4 focus:ring-mayhem-blue/40"
                placeholder="ROOM CODE"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <ChunkyButton
                variant="purple"
                size="lg"
                onClick={() => {
                  const valid = validateRoomCode(code);
                  if (!valid) {
                    setError('Enter a valid 6-character code');
                    return;
                  }
                  setError('');
                  goMode({ roomCode: valid });
                }}
              >
                Join
              </ChunkyButton>
            </div>
            {error && <p className="text-sm font-bold text-mayhem-red">{error}</p>}
          </div>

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
