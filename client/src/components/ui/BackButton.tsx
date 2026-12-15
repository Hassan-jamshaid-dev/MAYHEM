import { useNavigate } from 'react-router-dom';

/** Purple chunky 3D back tile matching setup mockups. */
export default function BackButton({ to }: { to?: string }) {
  const navigate = useNavigate();

  return (
    <button
      type="button"
      aria-label="Back"
      onClick={() => (to ? navigate(to) : navigate(-1))}
      className="group absolute left-[max(0.65rem,env(safe-area-inset-left))] top-[max(0.65rem,env(safe-area-inset-top))] z-20 sm:left-4 sm:top-4"
    >
      <span className="pointer-events-none absolute inset-x-0 bottom-0 top-1.5 rounded-[18px] border-[3.5px] border-black bg-[#5A1AAD]" />
      <span className="relative flex h-12 w-12 items-center justify-center rounded-[18px] border-[3.5px] border-black bg-gradient-to-b from-[#B057FF] to-[#8E2DE2] text-white shadow-[0_4px_0_0_rgba(0,0,0,0.3)] transition duration-150 group-hover:-translate-y-0.5 group-hover:brightness-110 group-active:translate-y-1 group-active:shadow-[0_1px_0_0_rgba(0,0,0,0.3)] sm:h-14 sm:w-14">
        <span className="pointer-events-none absolute inset-x-1.5 top-1.5 h-[42%] rounded-[12px] bg-gradient-to-b from-white/40 to-transparent" />
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden className="relative z-10">
          <path
            d="M15 5 L8 12 L15 19"
            stroke="currentColor"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
}
