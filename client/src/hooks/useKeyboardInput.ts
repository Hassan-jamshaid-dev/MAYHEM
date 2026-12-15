import { useEffect, useRef } from 'react';
import { TICK_MS, createEmptyInput, type PlayerInput } from '@mayhem/shared';
import { getHeldKeys, releaseHeldKeys, retainHeldKeys } from './heldKeys';

const DEFAULT_BIND = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  action: ['Space', 'KeyE'],
  action2: ['KeyF', 'ShiftLeft'],
};

/** Offline split-keyboard seat bindings (same as LocalMatchHost). */
export const OFFLINE_SEAT_BINDS: Record<
  string,
  { left: string[]; right: string[]; up: string[]; down: string[]; action: string[]; action2: string[] }
> = {
  p1: {
    left: ['KeyA'],
    right: ['KeyD'],
    up: ['KeyW'],
    down: ['KeyS'],
    action: ['Space'],
    action2: ['KeyF'],
  },
  p2: {
    left: ['ArrowLeft'],
    right: ['ArrowRight'],
    up: ['ArrowUp'],
    down: ['ArrowDown'],
    action: ['Enter'],
    action2: ['ShiftRight'],
  },
  p3: {
    left: ['KeyJ'],
    right: ['KeyL'],
    up: ['KeyI'],
    down: ['KeyK'],
    action: ['KeyU'],
    action2: ['KeyO'],
  },
  p4: {
    left: ['Numpad4'],
    right: ['Numpad6'],
    up: ['Numpad8'],
    down: ['Numpad5'],
    action: ['Numpad0'],
    action2: ['Numpad1'],
  },
};

export function inputFromHeld(keys: Set<string>, bind = DEFAULT_BIND): PlayerInput {
  const input = createEmptyInput();
  input.left = bind.left.some((c) => keys.has(c));
  input.right = bind.right.some((c) => keys.has(c));
  input.up = bind.up.some((c) => keys.has(c));
  input.down = bind.down.some((c) => keys.has(c));
  input.action = bind.action.some((c) => keys.has(c));
  input.action2 = bind.action2.some((c) => keys.has(c));
  return input;
}

export function inputForSeat(seatId: string, keys: Set<string>): PlayerInput {
  const bind = OFFLINE_SEAT_BINDS[seatId] ?? DEFAULT_BIND;
  return inputFromHeld(keys, bind);
}

/** Unit vector from held movement keys for a seat (0,0 if none). */
export function moveDirFromHeld(seatId: string, keys: Set<string>): { dx: number; dy: number } {
  const input = inputForSeat(seatId, keys);
  let dx = 0;
  let dy = 0;
  if (input.left) dx -= 1;
  if (input.right) dx += 1;
  if (input.up) dy -= 1;
  if (input.down) dy += 1;
  if (!dx && !dy) return { dx: 0, dy: 0 };
  const len = Math.hypot(dx, dy) || 1;
  return { dx: dx / len, dy: dy / len };
}

/**
 * Online / single-binding input: poll module held-key Set every sim tick.
 * Hold = continuous move (booleans stay true while key is down).
 */
export function useKeyboardInput(onInput: (input: PlayerInput) => void, enabled = true) {
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  useEffect(() => {
    if (!enabled) return;

    retainHeldKeys();
    const poll = () => {
      onInputRef.current(inputFromHeld(getHeldKeys()));
    };
    const id = window.setInterval(poll, TICK_MS);
    poll();

    return () => {
      window.clearInterval(id);
      releaseHeldKeys();
    };
  }, [enabled]);
}

/**
 * Offline multi-keyboard: retain the module held-key Set so LocalMatchHost
 * can poll every simulation step. Returns the live Set (same singleton).
 */
export function useKeySet(enabled = true) {
  const keys = useRef(getHeldKeys());

  useEffect(() => {
    if (!enabled) return;
    retainHeldKeys();
    keys.current = getHeldKeys();
    return () => {
      releaseHeldKeys();
    };
  }, [enabled]);

  return keys;
}
