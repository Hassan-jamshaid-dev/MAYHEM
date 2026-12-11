import { useEffect, useRef } from 'react';
import { createEmptyInput, type PlayerInput } from '@mayhem/shared';

const DEFAULT_BIND = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  action: ['Space', 'KeyE'],
  action2: ['KeyF', 'ShiftLeft'],
};

export function useKeyboardInput(onInput: (input: PlayerInput) => void, enabled = true) {
  const keys = useRef(new Set<string>());
  const onInputRef = useRef(onInput);
  onInputRef.current = onInput;

  useEffect(() => {
    if (!enabled) return;

    const down = (e: KeyboardEvent) => {
      keys.current.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
      emit();
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      emit();
    };

    const emit = () => {
      const k = keys.current;
      const input = createEmptyInput();
      input.left = DEFAULT_BIND.left.some((c) => k.has(c));
      input.right = DEFAULT_BIND.right.some((c) => k.has(c));
      input.up = DEFAULT_BIND.up.some((c) => k.has(c));
      input.down = DEFAULT_BIND.down.some((c) => k.has(c));
      input.action = DEFAULT_BIND.action.some((c) => k.has(c));
      input.action2 = DEFAULT_BIND.action2.some((c) => k.has(c));
      onInputRef.current(input);
    };

    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [enabled]);
}

export function useKeySet(enabled = true) {
  const keys = useRef(new Set<string>());

  useEffect(() => {
    if (!enabled) return;
    const down = (e: KeyboardEvent) => {
      keys.current.add(e.code);
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [enabled]);

  return keys;
}
