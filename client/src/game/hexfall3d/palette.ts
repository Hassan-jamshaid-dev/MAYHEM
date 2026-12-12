/** Plastic toy tile colors — purple / gold / cyan mix matching the mockup. */
export const TILE_PALETTE = [
  0x9b4dff, // vivid purple
  0xb24bff, // magenta-purple
  0xffd200, // gold
  0xffe86a, // light gold
  0x00aeff, // cyan
  0x3dbfff, // sky blue
] as const;

export function tilePaletteColor(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return TILE_PALETTE[Math.abs(h) % TILE_PALETTE.length];
}

export function hexToThreeColor(hex: string): number {
  const s = hex.startsWith('#') ? hex.slice(1) : hex;
  return parseInt(s, 16);
}

/** Ease-in fade warn curve: readable early warning, urgent near collapse. */
export function warnProgress(elapsedMs: number, fallingAt: number | null, fallDelayMs: number): number {
  if (fallingAt == null || fallDelayMs <= 0) return 0;
  const started = fallingAt - fallDelayMs;
  return Math.min(1, Math.max(0, (elapsedMs - started) / fallDelayMs));
}

/** Map warn progress → visual intensity (desaturate / opacity / pulse amp). */
export function warnVisual(t: number) {
  // Ease-in-out: soft read early, then a steep theatrical collapse ramp.
  const eased = t * t * (3 - 2 * t);
  const soft = t < 0.2 ? t * 0.4 : 0.2 * 0.4 + ((t - 0.2) / 0.8) * 0.95;
  const urgency = Math.min(1, Math.max(0, (t - 0.48) / 0.52));
  const opacity = 1 - soft * 0.38 - urgency * 0.28 - eased * 0.08;
  const desat = soft * 0.5 + urgency * 0.45;
  const pulse = soft * 0.5 + urgency * 1.05;
  const wobble = soft * 0.9 + urgency * 2.6;
  return { soft, urgency, opacity, desat, pulse, wobble };
}
