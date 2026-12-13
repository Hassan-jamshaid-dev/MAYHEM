import { HEX_LAYER_COLORS, hexLayerColor } from '@mayhem/shared';

/** Plastic toy tile colors — one solid hue per layer (top → bottom). */
export const TILE_PALETTE = [...HEX_LAYER_COLORS] as number[];

/** Face color for a stack layer (0 = top blue … 3 = bottom red). */
export function tilePaletteColor(layer: number): number {
  return hexLayerColor(layer);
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
  // Snappier with short fall delay: readable early, steep near collapse.
  const eased = t * t * (3 - 2 * t);
  const soft = t < 0.15 ? t * 0.55 : 0.15 * 0.55 + ((t - 0.15) / 0.85) * 0.95;
  const urgency = Math.min(1, Math.max(0, (t - 0.4) / 0.6));
  const opacity = 1 - soft * 0.38 - urgency * 0.28 - eased * 0.08;
  const desat = soft * 0.5 + urgency * 0.45;
  const pulse = soft * 0.5 + urgency * 1.05;
  const wobble = soft * 0.9 + urgency * 2.6;
  return { soft, urgency, opacity, desat, pulse, wobble };
}
