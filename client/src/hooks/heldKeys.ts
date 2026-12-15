/**
 * Module-singleton held-key Set for continuous movement.
 *
 * Survives React Strict Mode remounts — never cleared mid-match except
 * keyup / tab hide (then rebuilt via keydown incl. repeat, and Phaser
 * isDown re-assert each frame). Capture-phase listeners so canvas focus
 * cannot starve us. Attaches eagerly on import — do not wait for React.
 */

const held = new Set<string>();

let attached = false;

const BLOCK_DEFAULT = new Set([
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/** Codes we care about for movement / actions (Phaser dual-source). */
export const TRACKED_CODES = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyE',
  'KeyF',
  'KeyI',
  'KeyJ',
  'KeyK',
  'KeyL',
  'KeyU',
  'KeyO',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Enter',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'Numpad0',
  'Numpad1',
  'Numpad4',
  'Numpad5',
  'Numpad6',
  'Numpad8',
] as const;

function onDown(e: KeyboardEvent) {
  // ALWAYS add first — including e.repeat — so blur/clear races recover while held.
  held.add(e.code);
  if (e.repeat) return;
  if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
}

function onUp(e: KeyboardEvent) {
  held.delete(e.code);
}

function onVisibility() {
  // Backgrounded tabs can miss keyup — clear so we never leave stuck trues.
  if (document.visibilityState === 'hidden') held.clear();
}

function attach() {
  if (attached || typeof window === 'undefined') return;
  attached = true;
  window.addEventListener('keydown', onDown, true);
  window.addEventListener('keyup', onUp, true);
  document.addEventListener('visibilitychange', onVisibility);
}

/** Live Set mutated by keydown/keyup. Safe to poll every sim tick / frame. */
export function getHeldKeys(): Set<string> {
  attach();
  return held;
}

/** Re-assert a code is down (Phaser isDown dual-source). Does not remove. */
export function assertHeld(code: string): void {
  attach();
  held.add(code);
}

/**
 * Merge Phaser keyboard.isDown into the module Set each frame.
 * Re-heals after visibility clears while the physical key is still down.
 */
export function syncHeldFromPhaser(
  isDown: (code: string) => boolean,
  codes: readonly string[] = TRACKED_CODES
): void {
  attach();
  for (const code of codes) {
    if (isDown(code)) held.add(code);
  }
}

/** Ensure listeners exist. Safe to call every tick. Never clears the Set. */
export function retainHeldKeys(): void {
  attach();
}

/**
 * Intentionally a no-op: detaching mid-SPA drops keyup while a key is held
 * and Strict Mode remount pairs must not wipe continuous-move state.
 */
export function releaseHeldKeys(): void {
  // keep listeners for the lifetime of the page
}

// Eager attach — LocalMatchHost can poll before PlayPage mounts.
attach();
