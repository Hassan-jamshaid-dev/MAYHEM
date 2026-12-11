export type StickPose = 'idle' | 'jump' | 'wave' | 'cheer' | 'squat' | 'stride';

interface StickmanProps {
  color: string;
  pose?: StickPose;
  size?: number;
  className?: string;
  delay?: string;
  showCrown?: boolean;
}

/**
 * Thick-limbed faceless stickman matching the MAYHEM mockup silhouette.
 * Poses: stride/wave, jump (arms out), squat, cheer (arm+leg up), idle.
 */
export default function Stickman({
  color,
  pose = 'idle',
  size = 88,
  className = '',
  delay = '0s',
  showCrown = false,
}: StickmanProps) {
  const anim =
    pose === 'jump'
      ? 'animate-squash-jump'
      : pose === 'wave' || pose === 'stride'
        ? 'animate-wiggle'
        : pose === 'cheer'
          ? 'animate-cheer-bounce'
          : pose === 'squat'
            ? 'animate-squat-pulse'
            : 'animate-bob';

  // limb paths per pose (viewBox 0 0 80 110)
  const limbs = getLimbs(pose);

  return (
    <div
      className={`relative inline-flex ${anim} ${className}`}
      style={{ animationDelay: delay, width: size, height: size * 1.35 }}
    >
      {showCrown && (
        <div className="pointer-events-none absolute left-1/2 top-[-18%] z-20 -translate-x-1/2 animate-crown-float">
          <svg width={size * 0.55} height={size * 0.38} viewBox="0 0 48 36" aria-hidden>
            <defs>
              <radialGradient id="cg" cx="50%" cy="40%" r="50%">
                <stop offset="0%" stopColor="#FFE86A" stopOpacity="1" />
                <stop offset="100%" stopColor="#FFD200" stopOpacity="0" />
              </radialGradient>
            </defs>
            {/* light rays */}
            <g stroke="#FFD200" strokeWidth="1.5" opacity="0.85">
              <line x1="24" y1="2" x2="24" y2="-6" />
              <line x1="14" y1="6" x2="8" y2="-2" />
              <line x1="34" y1="6" x2="40" y2="-2" />
              <line x1="10" y1="14" x2="2" y2="10" />
              <line x1="38" y1="14" x2="46" y2="10" />
            </g>
            <ellipse cx="24" cy="18" rx="22" ry="14" fill="url(#cg)" />
            <path
              d="M6 28 L10 12 L18 20 L24 6 L30 20 L38 12 L42 28 Z"
              fill="#FFD200"
              stroke="#111"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <circle cx="10" cy="12" r="2.2" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
            <circle cx="24" cy="6" r="2.4" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
            <circle cx="38" cy="12" r="2.2" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
          </svg>
        </div>
      )}

      <svg width={size} height={size * 1.35} viewBox="0 0 80 110" className="overflow-visible drop-shadow-[0_6px_0_rgba(0,0,0,0.18)]">
        {/* soft ground shadow */}
        <ellipse cx="40" cy="104" rx="18" ry="4" fill="#000" opacity="0.18" />

        {/* limbs behind outline pass */}
        <g stroke={color} strokeWidth="11" strokeLinecap="round" fill="none">
          <path d={limbs.armL} />
          <path d={limbs.armR} />
          <path d={limbs.legL} />
          <path d={limbs.legR} />
          <path d={limbs.body} />
        </g>

        {/* black outline limbs */}
        <g stroke="#111" strokeWidth="3.6" strokeLinecap="round" fill="none" opacity="0.95">
          <path d={limbs.armL} />
          <path d={limbs.armR} />
          <path d={limbs.legL} />
          <path d={limbs.legR} />
          <path d={limbs.body} />
        </g>

        {/* head */}
        <circle cx={limbs.headX} cy={limbs.headY} r="16" fill={color} stroke="#111" strokeWidth="3.6" />
        {/* subtle highlight */}
        <circle cx={limbs.headX - 5} cy={limbs.headY - 5} r="4.5" fill="#fff" opacity="0.35" />
      </svg>
    </div>
  );
}

function getLimbs(pose: StickPose) {
  switch (pose) {
    case 'jump':
      // arms spread wide, legs tucked slightly — central yellow jumper
      return {
        headX: 40,
        headY: 20,
        body: 'M40 36 L40 62',
        armL: 'M40 44 L12 38',
        armR: 'M40 44 L68 38',
        legL: 'M40 62 L22 78',
        legR: 'M40 62 L58 78',
      };
    case 'wave':
    case 'stride':
      // mid-stride, one arm waving
      return {
        headX: 40,
        headY: 22,
        body: 'M40 38 L40 70',
        armL: 'M40 48 L18 30',
        armR: 'M40 48 L62 62',
        legL: 'M40 70 L24 96',
        legR: 'M40 70 L58 90',
      };
    case 'squat':
      // low athletic squat
      return {
        headX: 40,
        headY: 28,
        body: 'M40 44 L40 68',
        armL: 'M40 52 L18 66',
        armR: 'M40 52 L62 66',
        legL: 'M40 68 L22 88',
        legR: 'M40 68 L58 88',
      };
    case 'cheer':
      // one arm + one leg raised "Hooray"
      return {
        headX: 40,
        headY: 22,
        body: 'M40 38 L40 70',
        armL: 'M40 48 L22 66',
        armR: 'M40 48 L62 24',
        legL: 'M40 70 L28 98',
        legR: 'M40 70 L58 78',
      };
    default:
      return {
        headX: 40,
        headY: 22,
        body: 'M40 38 L40 72',
        armL: 'M40 48 L20 64',
        armR: 'M40 48 L60 64',
        legL: 'M40 72 L28 98',
        legR: 'M40 72 L52 98',
      };
  }
}
