import { useEffect, useState } from 'react';
import { AudioSettings } from '../../game/sfx';

/**
 * Compact arcade SFX / music sliders — persists via AudioSettings → localStorage.
 */
export default function VolumeControls({
  compact = false,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const [sfx, setSfx] = useState(AudioSettings.getSfxVolume());
  const [music, setMusic] = useState(AudioSettings.getMusicVolume());

  useEffect(() => {
    AudioSettings.unlock();
  }, []);

  return (
    <div
      className={`pointer-events-auto flex flex-col gap-1.5 rounded-[16px] border-[3px] border-black bg-gradient-to-b from-[#6B3AB5]/95 via-[#4A1F8E]/95 to-[#2A0B5C]/95 px-2.5 py-2 shadow-[0_4px_0_0_rgba(0,0,0,0.4)] ${
        compact ? 'min-w-[140px]' : 'min-w-[168px]'
      } ${className}`}
      onPointerDown={() => AudioSettings.unlock()}
    >
      <label className="flex items-center gap-2">
        <span className="w-10 shrink-0 font-display text-[10px] font-bold text-[#FFE86A] text-outline">
          SFX
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(sfx * 100)}
          aria-label="Sound effects volume"
          className="h-3 w-full min-h-[24px] cursor-pointer accent-[#FFD200] touch-manipulation sm:h-2 sm:min-h-0"
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setSfx(v);
            AudioSettings.setSfxVolume(v);
          }}
        />
      </label>
      <label className="flex items-center gap-2">
        <span className="w-10 shrink-0 font-display text-[10px] font-bold text-[#FFE86A] text-outline">
          MUS
        </span>
        <input
          type="range"
          min={0}
          max={100}
          value={Math.round(music * 100)}
          aria-label="Music volume"
          className="h-3 w-full min-h-[24px] cursor-pointer accent-[#3DBFFF] touch-manipulation sm:h-2 sm:min-h-0"
          onChange={(e) => {
            const v = Number(e.target.value) / 100;
            setMusic(v);
            AudioSettings.setMusicVolume(v);
          }}
        />
      </label>
    </div>
  );
}
