import React from 'react';
import { AudioSettings, Sfx } from '../../game/sfx';

type Variant = 'blue' | 'purple' | 'yellow' | 'green' | 'red' | 'navy' | 'white';

const variantClasses: Record<Variant, string> = {
  blue: 'bg-mayhem-blue text-white',
  purple: 'bg-mayhem-purple text-white',
  yellow: 'bg-gradient-to-b from-[#FFE86A] to-[#FFD200] text-white text-outline',
  green: 'bg-mayhem-green text-white',
  red: 'bg-mayhem-red text-white',
  navy: 'bg-mayhem-navy text-white',
  white: 'bg-white text-mayhem-navy',
};

interface Props extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  icon?: React.ReactNode;
}

const sizeClasses = {
  sm: 'px-3 py-1.5 text-sm gap-1.5 rounded-xl',
  md: 'px-5 py-2.5 text-base gap-2 rounded-2xl',
  lg: 'px-8 py-4 text-xl gap-2.5 rounded-2xl',
  xl: 'px-10 py-5 text-2xl min-w-[168px] gap-3 rounded-[22px]',
};

/**
 * Bubble / tactile arcade button — thick black border, inner top glow, chunky shadow.
 */
export default function ChunkyButton({
  variant = 'blue',
  size = 'md',
  icon,
  className = '',
  children,
  onClick,
  ...rest
}: Props) {
  return (
    <button
      className={`chunky-btn ${variantClasses[variant]} ${sizeClasses[size]} ${className}`}
      onClick={(e) => {
        AudioSettings.unlock();
        Sfx.click();
        onClick?.(e);
      }}
      {...rest}
    >
      <span className="chunky-btn-sheen" aria-hidden />
      {icon && <span className="relative z-[1] flex shrink-0 items-center">{icon}</span>}
      <span className="relative z-[1]">{children}</span>
    </button>
  );
}
