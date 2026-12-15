import { useCallback, useEffect, useRef, useState } from 'react';
import type { GameId } from '@mayhem/shared';
import {
  VIRTUAL_ACTION,
  VIRTUAL_ACTION2,
  VIRTUAL_MOVE_CODES,
  clearVirtualKeys,
  setVirtualButton,
  setVirtualMoveKeys,
} from '../../hooks/heldKeys';

const DEADZONE = 0.28;
const MAX_TRAVEL = 42;

type Props = {
  gameId?: GameId | string | null;
  /** Force visible even on fine pointer (desktop toggle). */
  force?: boolean;
  className?: string;
};

function labelsForGame(gameId?: string | null): {
  action?: string;
  action2?: string;
} {
  switch (gameId) {
    case 'bumper_brawl':
      return { action: 'Brake' };
    case 'body_swap':
      return { action: 'Swap' };
    case 'prison_escape':
      return { action: 'Use' };
    case 'king_of_the_hill':
      return { action: 'Dash' };
    case 'hex_fall':
      // Move-only — no Space binding in Hex Fall sim.
      return {};
    default:
      return { action: 'Action' };
  }
}

/**
 * Thumb-zone virtual stick + action buttons.
 * Writes into the module heldKeys Set (WASD / Space) so continuous move
 * matches keyboard polling in LocalMatchHost / HexFall / Phaser.
 */
export default function TouchControls({ gameId, force = false, className = '' }: Props) {
  const padRef = useRef<HTMLDivElement>(null);
  const pointerId = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });
  const labels = labelsForGame(gameId);
  const showAction = Boolean(labels.action);
  const showAction2 = Boolean(labels.action2);

  const applyStick = useCallback((dx: number, dy: number) => {
    const mag = Math.hypot(dx, dy);
    if (mag < DEADZONE) {
      setVirtualMoveKeys([]);
      setKnob({ x: 0, y: 0, active: true });
      return;
    }
    const nx = dx / Math.max(mag, 1e-6);
    const ny = dy / Math.max(mag, 1e-6);
    const codes: string[] = [];
    // Prefer cardinal dominance so diagonals still work but feel crisp.
    if (nx <= -DEADZONE) codes.push(VIRTUAL_MOVE_CODES.left);
    if (nx >= DEADZONE) codes.push(VIRTUAL_MOVE_CODES.right);
    if (ny <= -DEADZONE) codes.push(VIRTUAL_MOVE_CODES.up);
    if (ny >= DEADZONE) codes.push(VIRTUAL_MOVE_CODES.down);
    setVirtualMoveKeys(codes);
    const travel = Math.min(mag, 1) * MAX_TRAVEL;
    setKnob({ x: nx * travel, y: ny * travel, active: true });
  }, []);

  const endStick = useCallback(() => {
    pointerId.current = null;
    setVirtualMoveKeys([]);
    setKnob({ x: 0, y: 0, active: false });
  }, []);

  const onPadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const el = padRef.current;
    if (!el) return;
    pointerId.current = e.pointerId;
    el.setPointerCapture(e.pointerId);
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.min(rect.width, rect.height) / 2;
    applyStick((e.clientX - cx) / radius, (e.clientY - cy) / radius);
  };

  const onPadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return;
    e.preventDefault();
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const radius = Math.min(rect.width, rect.height) / 2;
    applyStick((e.clientX - cx) / radius, (e.clientY - cy) / radius);
  };

  const onPadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerId.current !== e.pointerId) return;
    e.preventDefault();
    endStick();
  };

  const bindButton = (code: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      setVirtualButton(code, true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      setVirtualButton(code, false);
    },
    onPointerCancel: (e: React.PointerEvent) => {
      e.preventDefault();
      setVirtualButton(code, false);
    },
    onLostPointerCapture: () => {
      setVirtualButton(code, false);
    },
  });

  useEffect(() => {
    return () => clearVirtualKeys();
  }, []);

  // Always mount when parent asks — visibility handled by parent / CSS.
  void force;

  return (
    <div
      className={`touch-controls pointer-events-none absolute inset-0 z-40 ${className}`}
      aria-hidden={false}
    >
      {/* Left stick */}
      <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))] sm:bottom-4 sm:left-3 landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] landscape:left-[max(0.35rem,env(safe-area-inset-left))]">
        <div
          ref={padRef}
          className="pointer-events-auto relative h-[118px] w-[118px] touch-none select-none rounded-full border-[3.5px] border-black/80 bg-black/35 shadow-[0_4px_0_0_rgba(0,0,0,0.35)] backdrop-blur-[2px] sm:h-[132px] sm:w-[132px] landscape:h-[100px] landscape:w-[100px]"
          style={{ touchAction: 'none' }}
          onPointerDown={onPadPointerDown}
          onPointerMove={onPadPointerMove}
          onPointerUp={onPadPointerUp}
          onPointerCancel={onPadPointerUp}
          role="application"
          aria-label="Move stick"
        >
          <span className="pointer-events-none absolute inset-[18%] rounded-full border-2 border-white/25" />
          <span
            className={`pointer-events-none absolute left-1/2 top-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-black bg-gradient-to-b from-[#FFE86A] to-[#FFD200] shadow-[0_3px_0_0_rgba(0,0,0,0.4)] transition-[box-shadow] sm:h-12 sm:w-12 landscape:h-10 landscape:w-10 ${
              knob.active ? 'brightness-110' : 'opacity-90'
            }`}
            style={{
              transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))`,
            }}
          />
        </div>
      </div>

      {/* Right actions */}
      {(showAction || showAction2) && (
        <div className="pointer-events-none absolute bottom-[max(0.75rem,env(safe-area-inset-bottom))] right-[max(0.5rem,env(safe-area-inset-right))] flex flex-col items-end gap-2.5 sm:bottom-4 sm:right-3 landscape:bottom-[max(0.5rem,env(safe-area-inset-bottom))] landscape:right-[max(0.35rem,env(safe-area-inset-right))] landscape:gap-2">
          {showAction2 && (
            <button
              type="button"
              className="pointer-events-auto touch-none select-none rounded-full border-[3.5px] border-black bg-gradient-to-b from-[#4DC8FF] to-[#0084FF] px-4 py-3 font-display text-sm font-bold uppercase text-white text-outline shadow-[0_4px_0_0_rgba(0,0,0,0.4)] active:translate-y-1 active:shadow-[0_1px_0_0_rgba(0,0,0,0.4)] landscape:px-3 landscape:py-2.5 landscape:text-xs"
              style={{ touchAction: 'none', minWidth: 72, minHeight: 52 }}
              aria-label={labels.action2}
              {...bindButton(VIRTUAL_ACTION2)}
            >
              {labels.action2}
            </button>
          )}
          {showAction && (
            <button
              type="button"
              className="pointer-events-auto touch-none select-none rounded-full border-[3.5px] border-black bg-gradient-to-b from-[#FF7A7A] to-[#FF3B3B] px-5 py-4 font-display text-base font-bold uppercase text-white text-outline shadow-[0_5px_0_0_rgba(0,0,0,0.4)] active:translate-y-1 active:shadow-[0_1px_0_0_rgba(0,0,0,0.4)] sm:px-6 sm:py-5 sm:text-lg landscape:px-4 landscape:py-3.5 landscape:text-sm"
              style={{ touchAction: 'none', minWidth: 88, minHeight: 64 }}
              aria-label={labels.action}
              {...bindButton(VIRTUAL_ACTION)}
            >
              {labels.action}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
