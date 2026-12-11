import Stickman from '../ui/Stickman';

/**
 * Center stage matching the mockup:
 * blue stride/wave · yellow jump+crown · red squat · green cheer
 * on a circular purple/magenta platform with yellow accents.
 */
export default function HeroStage() {
  return (
    <div className="relative mx-auto flex w-full max-w-2xl flex-col items-center justify-end pt-4">
      {/* stickmen — expressive poses */}
      <div className="relative z-10 mb-[-14px] flex w-full max-w-md items-end justify-center gap-0 sm:gap-1">
        <Stickman
          color="#0084FF"
          pose="stride"
          delay="0s"
          size={82}
          className="translate-y-1 -rotate-3"
        />
        <Stickman
          color="#FFD200"
          pose="jump"
          delay="0.15s"
          size={108}
          showCrown
          className="-translate-y-8 sm:-translate-y-10"
        />
        <Stickman
          color="#FF3B3B"
          pose="squat"
          delay="0.35s"
          size={86}
          className="translate-y-2 rotate-2"
        />
        <Stickman
          color="#2ECC71"
          pose="cheer"
          delay="0.08s"
          size={84}
          className="-translate-y-1 -rotate-2"
        />
      </div>

      {/* circular purple/magenta platform with yellow trim */}
      <div className="relative z-0 w-[min(94vw,460px)] animate-platform-pulse">
        <svg viewBox="0 0 460 140" className="w-full drop-shadow-[0_12px_18px_rgba(90,31,184,0.45)]">
          <defs>
            <linearGradient id="platTop" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="55%" stopColor="#8E2DE2" />
              <stop offset="100%" stopColor="#6B1FC4" />
            </linearGradient>
            <linearGradient id="platYellow" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE86A" />
              <stop offset="100%" stopColor="#FFD200" />
            </linearGradient>
            <radialGradient id="platShine" cx="40%" cy="30%" r="55%">
              <stop offset="0%" stopColor="#fff" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#fff" stopOpacity="0" />
            </radialGradient>
          </defs>
          {/* soft shadow */}
          <ellipse cx="230" cy="98" rx="200" ry="32" fill="#3B0F7A" opacity="0.35" />
          {/* outer magenta rim */}
          <ellipse cx="230" cy="72" rx="200" ry="42" fill="#E05ACF" stroke="#111" strokeWidth="5.5" />
          {/* main purple disc */}
          <ellipse cx="230" cy="66" rx="188" ry="36" fill="url(#platTop)" stroke="#111" strokeWidth="5" />
          {/* yellow accent ring */}
          <ellipse
            cx="230"
            cy="62"
            rx="148"
            ry="26"
            fill="url(#platYellow)"
            stroke="#111"
            strokeWidth="4.5"
          />
          {/* inner magenta */}
          <ellipse cx="230" cy="60" rx="96" ry="16" fill="#B24BFF" stroke="#111" strokeWidth="3.5" />
          <ellipse cx="230" cy="58" rx="50" ry="8" fill="#FFE86A" opacity="0.55" />
          <ellipse cx="230" cy="62" rx="188" ry="36" fill="url(#platShine)" />
        </svg>
      </div>
    </div>
  );
}
