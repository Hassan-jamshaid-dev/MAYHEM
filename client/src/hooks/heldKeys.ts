/**
 * Module-singleton held-key Set for continuous movement.
 *
 * Survives React Strict Mode remounts — never cleared mid-match except
 * keyup / tab hide (then rebuilt via keydown incl. repeat, and Phaser
 * isDown re-assert each frame). Capture-phase listeners so canvas focus
 * cannot starve us. Attaches eagerly on import — do not wait for React.
 *
 * Touch / virtual controls write into the same Set via pressVirtualKey /
 * setVirtualMoveKeys so LocalMatchHost + HexFall poll paths stay identical.
 */

const held = new Set<string>();

/** Codes held exclusively by the virtual stick (replaced each update). */
const virtualMove = new Set<string>();

/** Refcounts for virtual action buttons (multi-touch safe). */
const virtualButtons = new Map<string, number>();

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

/** P1 seat move codes — what the on-screen stick drives. */
export const VIRTUAL_MOVE_CODES = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
} as const;

export const VIRTUAL_ACTION = 'Space';
export const VIRTUAL_ACTION2 = 'KeyF';

function onDown(e: KeyboardEvent) {
  // ALWAYS add first — including e.repeat — so blur/clear races recover while held.
  held.add(e.code);
  if (e.repeat) return;
  if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
}

function onUp(e: KeyboardEvent) {
  held.delete(e.code);
}

function clearAllVirtual() {
  for (const code of virtualMove) held.delete(code);
  virtualMove.clear();
  for (const code of virtualButtons.keys()) held.delete(code);
  virtualButtons.clear();
}

function onVisibility() {
  // Backgrounded tabs can miss keyup — clear so we never leave stuck trues.
  if (document.visibilityState === 'hidden') {
    held.clear();
    clearAllVirtual();
  }
}

function attach() {
  if (attached || typeof window === 'undefined') return;
  attached = true;
  window.addEventListener('keydown', onDown, true);
  window.addEventListener('keyup', onUp, true);
  document.addEventListener('visibilitychange', onVisibility);
}

/** Live Set mutated by keydown/keyup + virtual controls. Safe to poll every sim tick. */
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

/**
 * Replace virtual stick direction keys (WASD). Pass empty to release all.
 * Same held-key semantics as keyboard — LocalMatchHost polls continuously.
 */
export function setVirtualMoveKeys(activeCodes: readonly string[]): void {
  attach();
  const next = new Set(activeCodes);
  for (const code of virtualMove) {
    if (!next.has(code)) {
      held.delete(code);
      virtualMove.delete(code);
    }
  }
  for (const code of next) {
    held.add(code);
    virtualMove.add(code);
  }
}

/** Press/release a virtual action button with refcounting (multi-touch safe). */
export function setVirtualButton(code: string, down: boolean): void {
  attach();
  const prev = virtualButtons.get(code) || 0;
  if (down) {
    virtualButtons.set(code, prev + 1);
    held.add(code);
    return;
  }
  const next = prev - 1;
  if (next <= 0) {
    virtualButtons.delete(code);
    held.delete(code);
  } else {
    virtualButtons.set(code, next);
  }
}

/** Release every virtual stick / button code (pointer cancel, unmount). */
export function clearVirtualKeys(): void {
  attach();
  clearAllVirtual();
}

// Eager attach — LocalMatchHost can poll before PlayPage mounts.
attach();
