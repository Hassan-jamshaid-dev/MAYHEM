import type { CosmeticItem } from './types';

export const COSMETICS_CATALOG: CosmeticItem[] = [
  // Colors
  { id: 'color_blue', name: 'Arcade Blue', type: 'color', price: 0, preview: '#0095FF', unlockDefault: true },
  { id: 'color_yellow', name: 'Banana Yellow', type: 'color', price: 0, preview: '#FFD200', unlockDefault: true },
  { id: 'color_red', name: 'Mayhem Red', type: 'color', price: 0, preview: '#FF3B3B', unlockDefault: true },
  { id: 'color_green', name: 'Go Green', type: 'color', price: 0, preview: '#2ED33C', unlockDefault: true },
  { id: 'color_purple', name: 'Royal Purple', type: 'color', price: 100, preview: '#8C32FF' },
  { id: 'color_orange', name: 'Sunset Orange', type: 'color', price: 100, preview: '#FF8C00' },
  { id: 'color_pink', name: 'Hot Pink', type: 'color', price: 150, preview: '#FF4DC4' },
  { id: 'color_cyan', name: 'Ice Cyan', type: 'color', price: 150, preview: '#00E5FF' },

  // Skins
  { id: 'skin_classic', name: 'Classic Stick', type: 'skin', price: 0, preview: 'classic', unlockDefault: true },
  { id: 'skin_chunky', name: 'Chunky', type: 'skin', price: 200, preview: 'chunky' },
  { id: 'skin_tall', name: 'Tall Boy', type: 'skin', price: 200, preview: 'tall' },
  { id: 'skin_tiny', name: 'Tiny Terror', type: 'skin', price: 250, preview: 'tiny' },
  { id: 'skin_crown', name: 'Crowned', type: 'skin', price: 400, preview: 'crown' },

  // Trails
  { id: 'trail_none', name: 'No Trail', type: 'trail', price: 0, preview: 'none', unlockDefault: true },
  { id: 'trail_spark', name: 'Sparkle', type: 'trail', price: 150, preview: 'spark' },
  { id: 'trail_confetti', name: 'Confetti', type: 'trail', price: 250, preview: 'confetti' },
  { id: 'trail_flame', name: 'Flame', type: 'trail', price: 300, preview: 'flame' },
  { id: 'trail_rainbow', name: 'Rainbow', type: 'trail', price: 500, preview: 'rainbow' },

  // Victory anims
  { id: 'victory_wave', name: 'Victory Wave', type: 'victory', price: 0, preview: 'wave', unlockDefault: true },
  { id: 'victory_spin', name: 'Spin Out', type: 'victory', price: 200, preview: 'spin' },
  { id: 'victory_flex', name: 'Flex', type: 'victory', price: 250, preview: 'flex' },
  { id: 'victory_confetti', name: 'Confetti Blast', type: 'victory', price: 400, preview: 'confetti' },
];

export function getDefaultUnlocks(): string[] {
  return COSMETICS_CATALOG.filter((c) => c.unlockDefault).map((c) => c.id);
}

export function getCosmeticById(id: string): CosmeticItem | undefined {
  return COSMETICS_CATALOG.find((c) => c.id === id);
}

export function defaultLoadout() {
  return {
    equippedColor: 'color_blue',
    equippedSkin: 'skin_classic',
    equippedTrail: 'trail_none',
    equippedVictory: 'victory_wave',
  };
}
