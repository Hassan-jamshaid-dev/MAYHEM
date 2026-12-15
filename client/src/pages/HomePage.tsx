import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import ArcadeBackground from '../components/ui/ArcadeBackground';
import ConfettiRain from '../components/ui/ConfettiRain';
import ChunkyButton from '../components/ui/ChunkyButton';
import VolumeControls from '../components/ui/VolumeControls';
import { IconCart, IconController } from '../components/ui/Icons';
import MayhemLogo from '../components/home/MayhemLogo';
import PlayerBar from '../components/home/PlayerBar';
import HeroStage from '../components/home/HeroStage';
import { useGuest } from '../state/GuestContext';
import { AudioSettings } from '../game/sfx';

export default function HomePage() {
  const { loading, error } = useGuest();

  useEffect(() => {
    const unlock = () => AudioSettings.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  return (
    <div className="relative flex min-h-full min-h-[100dvh] flex-col overflow-hidden">
      <ArcadeBackground intensity="full" />
      <ConfettiRain count={32} />

      <header className="relative z-20 flex items-start justify-between gap-3 px-3 pb-2 pt-[max(1rem,env(safe-area-inset-top))] sm:gap-4 sm:px-8 sm:pt-5">
        <MayhemLogo />
        <div className="flex max-w-[48%] flex-col items-end gap-2 sm:max-w-none">
          {!loading && <PlayerBar />}
          <VolumeControls compact className="max-w-[140px] sm:max-w-none" />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-3 sm:px-4">
        <HeroStage />
        {error && (
          <p className="mt-3 rounded-xl border-[3px] border-black bg-white/85 px-3 py-1.5 text-sm font-bold text-mayhem-navy shadow-chunky-sm">
            {error}
          </p>
        )}
      </main>

      <footer className="relative z-20 flex flex-wrap items-center justify-center gap-3 px-3 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-4 sm:gap-5 sm:px-4 sm:pb-10">
        <Link to="/offline" className="animate-btn-pop" style={{ animationDelay: '0.05s' }}>
          <ChunkyButton
            variant="purple"
            size="xl"
            className="min-w-[132px] px-7 py-4 text-xl sm:min-w-[168px] sm:px-10 sm:py-5 sm:text-2xl"
            icon={<IconController size={28} />}
          >
            Play
          </ChunkyButton>
        </Link>
        <Link to="/shop" className="animate-btn-pop" style={{ animationDelay: '0.12s' }}>
          <ChunkyButton
            variant="yellow"
            size="xl"
            className="min-w-[132px] px-7 py-4 text-xl sm:min-w-[168px] sm:px-10 sm:py-5 sm:text-2xl"
            icon={<IconCart size={28} />}
          >
            Shop
          </ChunkyButton>
        </Link>
      </footer>
    </div>
  );
}
