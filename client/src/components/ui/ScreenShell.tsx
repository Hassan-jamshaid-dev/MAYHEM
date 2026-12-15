import type { ReactNode } from 'react';
import ArcadeBackground from './ArcadeBackground';
import ConfettiRain from './ConfettiRain';

interface Props {
  children: ReactNode;
  confetti?: number;
  intensity?: 'full' | 'soft';
  className?: string;
}

/** Consistent arcade chrome wrapper for every menu screen. */
export default function ScreenShell({
  children,
  confetti = 18,
  intensity = 'soft',
  className = '',
}: Props) {
  return (
    <div
      className={`relative flex min-h-full min-h-[100dvh] flex-col overflow-x-hidden overflow-y-auto ${className}`}
    >
      <ArcadeBackground intensity={intensity} />
      {confetti > 0 && <ConfettiRain count={confetti} />}
      <div className="relative z-10 flex min-h-full min-h-[100dvh] flex-1 flex-col safe-pad-y">
        {children}
      </div>
    </div>
  );
}
