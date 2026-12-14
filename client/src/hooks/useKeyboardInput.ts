import { useEffect, useRef } from 'react';
import { TICK_MS, createEmptyInput, type PlayerInput } from '@mayhem/shared';

const DEFAULT_BIND = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  action: ['Space', 'KeyE'],
  action2: ['KeyF', 'ShiftLeft'],
};

function inputFromHeld(keys: Set<string>, bind = DEFAULT_BIND): PlayerInput {
  const input = createEmptyInput();
  input.left = bind.left.some((c) => keys.has(c));
  input.right = bind.right.some((c) => keys.has(c));
  input.up = bind.up.some((c) => keys.has(c));
  input.down = bind.down.some((c) => keys.has(c));
  input.action = bind.action.some((c) => keys.has(c));
  input.action2 = bind.action2.some((c) => keys.has(c));
  return input;
}

/**
 * Online / single-binding input: held-state Set + poll every sim tick.
 * Sanity (Body Swap / Prison Escape / all arcade modes):
 * - keydown → Set.add (idempotent), keyup → Set.delete — never toggle
 * - ignore e.repeat for preventDefault spam, but still re-assert Set.add
 * - interval re-reads the Set every TICK_MS so hold = continuous move
 */
export function useKeyboardInput(onInput: (input: PlayerInput) => void, enabled = true) {
  const keys = useRef(new Set<string>());
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  useEffect(() => {
    if (!enabled) return;

    const poll = () => {
      onInputRef.current(inputFromHeld(keys.current));
    };

    const down = (e: KeyboardEvent) => {
      // Re-assert hold even on browser key-repeat (covers blur/clear races).
      // Never treat keydown as a one-shot impulse; never xor/toggle.
      keys.current.add(e.code);
      if (e.repeat) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      poll(); // immediate edge so first frame isn't waiting on the interval
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      poll();
    };
    const blur = () => {
      keys.current.clear();
      poll();
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    // Poll held state every tick — continuous move while key is down.
    const id = window.setInterval(poll, TICK_MS);
    poll();

    return () => {
      window.clearInterval(id);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      keys.current.clear();
    };
  }, [enabled]);
}

/**
 * Offline multi-keyboard: expose the held-key Set so the match host can
 * poll bindings every simulation step (same continuous-hold semantics).
 * Sanity: keydown adds / keyup deletes only — host polls Set each step.
 * Used by Prison Escape, Body Swap, Bumper, KOTH, Hex Fall offline.
 */
export function useKeySet(enabled = true) {
  const keys = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) {
      keys.current.clear();
      return;
    }
    const down = (e: KeyboardEvent) => {
      // Always add — even on e.repeat — so a cleared Set recovers while held.
      keys.current.add(e.code);
      if (e.repeat) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
    };
    const blur = () => {
      keys.current.clear();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      keys.current.clear();
    };
  }, [enabled]);

  return keys;
}
