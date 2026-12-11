import { IconCrown } from '../ui/Icons';

export default function MayhemLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`relative inline-flex items-start ${className}`}>
      {/* multicolor paint splat behind logo */}
      <svg
        className="absolute -left-7 -top-10 h-32 w-44 -rotate-6"
        viewBox="0 0 180 140"
        aria-hidden
      >
        <ellipse cx="78" cy="70" rx="62" ry="46" fill="#8E2DE2" opacity="0.92" />
        <ellipse cx="118" cy="58" rx="44" ry="34" fill="#FF8C00" opacity="0.88" />
        <ellipse cx="58" cy="52" rx="32" ry="26" fill="#0084FF" opacity="0.85" />
        <ellipse cx="100" cy="88" rx="28" ry="20" fill="#FFD200" opacity="0.9" />
        <circle cx="42" cy="88" r="14" fill="#2ECC71" opacity="0.9" />
        <circle cx="140" cy="86" r="11" fill="#FF3B3B" opacity="0.75" />
        <circle cx="128" cy="40" r="9" fill="#FFE86A" />
        <circle cx="48" cy="40" r="8" fill="#7AD4FF" />
      </svg>

      <div className="relative z-10" style={{ transform: 'rotate(-5deg)' }}>
        {/* yellow crown on first M */}
        <div className="absolute -top-8 left-1 animate-pulse-glow">
          <IconCrown size={36} />
        </div>

        <h1 className="mayhem-logo-text font-display text-[2.75rem] font-bold leading-none tracking-tight sm:text-6xl">
          <span className="inline-block -rotate-[8deg] origin-bottom">M</span>
          <span>AYHEM</span>
        </h1>
      </div>
    </div>
  );
}
