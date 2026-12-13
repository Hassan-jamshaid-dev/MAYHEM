import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import ArcadeBackground from '../components/ui/ArcadeBackground';
import ConfettiRain from '../components/ui/ConfettiRain';
import ChunkyButton from '../components/ui/ChunkyButton';
import VolumeControls from '../components/ui/VolumeControls';
import { IconCart, IconController, IconGlobe } from '../components/ui/Icons';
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
    <div className="relative flex min-h-full flex-col overflow-hidden">
      <ArcadeBackground intensity="full" />
      <ConfettiRain count={32} />

      <header className="relative z-20 flex items-start justify-between gap-4 px-4 pb-2 pt-5 sm:px-8">
        <MayhemLogo />
        <div className="flex flex-col items-end gap-2">
          {!loading && <PlayerBar />}
          <VolumeControls compact />
        </div>
      </header>

      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4">
        <HeroStage />
        {error && (
          <p className="mt-3 rounded-xl border-[3px] border-black bg-white/85 px-3 py-1.5 text-sm font-bold text-mayhem-navy shadow-chunky-sm">
            {error}
          </p>
        )}
      </main>

      <footer className="relative z-20 flex flex-wrap items-center justify-center gap-3 px-4 pb-10 pt-4 sm:gap-5">
        <Link to="/online" className="animate-btn-pop" style={{ animationDelay: '0.05s' }}>
          <ChunkyButton variant="blue" size="xl" icon={<IconGlobe size={28} />}>
            Online
          </ChunkyButton>
        </Link>
        <Link to="/offline" className="animate-btn-pop" style={{ animationDelay: '0.12s' }}>
          <ChunkyButton variant="purple" size="xl" icon={<IconController size={28} />}>
            Offline
          </ChunkyButton>
        </Link>
        <Link to="/shop" className="animate-btn-pop" style={{ animationDelay: '0.2s' }}>
          <ChunkyButton variant="yellow" size="xl" icon={<IconCart size={28} />}>
            Shop
          </ChunkyButton>
        </Link>
      </footer>
    </div>
  );
}
