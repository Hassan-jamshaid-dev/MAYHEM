import type { ReactNode, SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function base({ size = 24, className, children, ...rest }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden
      {...rest}
    >
      {children}
    </svg>
  );
}

export function IconGlobe({ size = 28, ...rest }: IconProps) {
  return base({
    size,
    ...rest,
    children: (
      <>
        <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.2" />
        <ellipse cx="12" cy="12" rx="4" ry="9" stroke="currentColor" strokeWidth="2.2" />
        <path d="M3.5 12h17M12 3.5c2.2 2.4 3.4 5.2 3.4 8.5S14.2 18.1 12 20.5C9.8 18.1 8.6 15.3 8.6 12S9.8 5.9 12 3.5Z" stroke="currentColor" strokeWidth="2.2" />
        <path d="M4.2 8.2h15.6M4.2 15.8h15.6" stroke="currentColor" strokeWidth="2" />
      </>
    ),
  });
}

export function IconController({ size = 28, ...rest }: IconProps) {
  return base({
    size,
    ...rest,
    children: (
      <>
        <path
          d="M7.5 8.5h9c2.8 0 4.5 2.2 4 4.6l-.8 3.6c-.4 1.7-2 2.8-3.7 2.8h-1.4c-1 0-1.9-.5-2.4-1.4l-.5-.9a1.2 1.2 0 0 0-2 0l-.5.9c-.5.9-1.4 1.4-2.4 1.4H5.9c-1.7 0-3.3-1.1-3.7-2.8l-.8-3.6C.9 10.7 2.7 8.5 5.5 8.5h2Z"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path d="M8 12.5v3M6.5 14h3" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="15.2" cy="12.8" r="1.1" fill="currentColor" />
        <circle cx="17.4" cy="14.8" r="1.1" fill="currentColor" />
      </>
    ),
  });
}

export function IconCart({ size = 24, ...rest }: IconProps) {
  return base({
    size,
    ...rest,
    children: (
      <>
        <path
          d="M3.5 5h1.8l1.2 1.5h11.4l-1.4 7.2H8.2L6.4 6.2"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9.2" cy="18.2" r="1.5" fill="currentColor" />
        <circle cx="16.2" cy="18.2" r="1.5" fill="currentColor" />
        <path d="M8.2 13.7h7.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      </>
    ),
  });
}

export function IconPerson({ size = 20, ...rest }: IconProps) {
  return base({
    size,
    ...rest,
    children: (
      <>
        <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="2.2" />
        <path
          d="M5.5 19c1.6-3.2 3.8-4.5 6.5-4.5s4.9 1.3 6.5 4.5"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      </>
    ),
  });
}

export function IconCoin({ size = 22, ...rest }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden {...rest}>
      <circle cx="12" cy="12" r="9" fill="#FFD700" stroke="#111" strokeWidth="2" />
      <circle cx="12" cy="12" r="6.2" fill="#FFE86A" stroke="#C99400" strokeWidth="1.4" />
      <path
        d="M12.2 7.4v1.2m0 6.8v1.2M10 10.2c.4-.7 1-.9 2-.9 1.3 0 2.1.6 2.1 1.6 0 2.2-4.1 1.4-4.1 3.5 0 1 .9 1.6 2.1 1.6 1.1 0 1.8-.4 2.2-1.1"
        stroke="#C99400"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function IconCrown({ size = 28, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size * 0.7} viewBox="0 0 40 28" className={className} aria-hidden>
      <defs>
        <linearGradient id="crownGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE86A" />
          <stop offset="100%" stopColor="#FFD200" />
        </linearGradient>
        <filter id="crownSoft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="1.2" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <path
        d="M4 22 L8 8 L16 16 L20 4 L24 16 L32 8 L36 22 Z"
        fill="url(#crownGrad)"
        stroke="#111"
        strokeWidth="2.4"
        strokeLinejoin="round"
        filter="url(#crownSoft)"
      />
      <circle cx="8" cy="8" r="2" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
      <circle cx="20" cy="4" r="2.2" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
      <circle cx="32" cy="8" r="2" fill="#FF8C00" stroke="#111" strokeWidth="1.2" />
    </svg>
  );
}
