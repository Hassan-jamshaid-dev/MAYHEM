import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useGuest } from '../../state/GuestContext';
import { IconCart, IconCoin, IconPerson } from '../ui/Icons';

export default function PlayerBar() {
  const { profile, setDisplayName } = useGuest();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.displayName || 'Player');

  if (!profile) return null;

  return (
    <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5 sm:gap-2.5">
      {/* player pill */}
      <div className="status-pill flex min-h-[44px] items-center gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-white">
          <IconPerson size={16} />
        </span>
        {editing ? (
          <input
            className="w-24 rounded bg-white/10 px-2 py-0.5 font-display font-bold outline-none sm:w-28"
            value={name}
            maxLength={16}
            autoFocus
            onChange={(e) => setName(e.target.value)}
            onBlur={async () => {
              setEditing(false);
              try {
                await setDisplayName(name);
              } catch {
                setName(profile.displayName);
              }
            }}
            onKeyDown={async (e) => {
              if (e.key === 'Enter') {
                (e.target as HTMLInputElement).blur();
              }
            }}
          />
        ) : (
          <button
            className="max-w-[5.5rem] truncate font-display font-bold text-white sm:max-w-[9rem]"
            onClick={() => {
              setName(profile.displayName);
              setEditing(true);
            }}
            title="Edit name"
          >
            {profile.displayName}
          </button>
        )}
      </div>

      {/* currency pill */}
      <div className="status-pill flex min-h-[44px] items-center gap-1.5 px-2.5 py-1.5 sm:gap-2 sm:px-3 sm:py-2">
        <IconCoin size={22} />
        <span className="font-display font-bold text-white">{profile.coins}</span>
      </div>

      {/* purple cart square */}
      <Link
        to="/shop"
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-[3px] border-black bg-mayhem-purple text-white shadow-chunky-sm transition duration-150 active:translate-y-1 active:shadow-chunky-pressed [@media(hover:hover)_and_(pointer:fine)]:hover:-translate-y-0.5 [@media(hover:hover)_and_(pointer:fine)]:hover:brightness-110"
        aria-label="Shop"
      >
        <IconCart size={20} />
      </Link>
    </div>
  );
}
