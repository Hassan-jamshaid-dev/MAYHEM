import { IconCrown } from './Icons';

/** Compact MAYHEM wordmark with crown on the M — setup screen header. */
export default function SetupLogo({ className = '' }: { className?: string }) {
  return (
    <div className={`relative inline-flex items-start justify-center ${className}`}>
      <div className="absolute -top-7 left-[0.05em] z-10 animate-pulse-glow sm:-top-8">
        <IconCrown size={32} />
      </div>
      <h1 className="mayhem-logo-text font-display text-[2.6rem] font-bold leading-none tracking-wide sm:text-5xl">
        <span className="inline-block origin-bottom -rotate-[7deg]">M</span>
        <span className="inline-block -ml-[0.02em]">AYHEM</span>
      </h1>
    </div>
  );
}
