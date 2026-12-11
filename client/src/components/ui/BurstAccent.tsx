/** White burst accents flanking yellow action buttons in mockups. */
export default function BurstAccent({ side = 'left' }: { side?: 'left' | 'right' }) {
  const flip = side === 'right' ? 'scale-x-[-1]' : '';
  return (
    <svg
      className={`h-11 w-11 shrink-0 text-white drop-shadow-[0_2px_0_rgba(0,0,0,0.4)] sm:h-14 sm:w-14 ${flip}`}
      viewBox="0 0 56 56"
      aria-hidden
    >
      <path
        d="M10 28 L2 24 M10 28 L4 16 M10 28 L5 36 M10 28 L18 18 M10 28 L16 34"
        stroke="currentColor"
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M22 12 L18 2 M22 12 L28 6 M22 12 L16 8"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M24 40 L20 50 M24 40 L30 46 M24 40 L18 46"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <path
        d="M30 22 L38 16 M30 34 L38 38"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.7"
      />
    </svg>
  );
}
