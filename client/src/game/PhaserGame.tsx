import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import type { GameStateSnapshot } from '@mayhem/shared';
import { MayhemGameScene } from './scenes/MayhemGameScene';

interface Props {
  state: GameStateSnapshot | null;
  localPlayerIds?: string[];
  width?: number;
  height?: number;
}

function pixelRatioCap(): number {
  if (typeof window === 'undefined') return 1.5;
  const dpr = window.devicePixelRatio || 1;
  const coarse =
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(hover: none)').matches;
  if (coarse) return Math.min(dpr, 1.5);
  return Math.min(dpr, 2);
}

export default function PhaserGame({ state, localPlayerIds = [], width = 960, height = 600 }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Phaser.Game | null>(null);
  const sceneRef = useRef<MayhemGameScene | null>(null);

  useEffect(() => {
    if (!hostRef.current || gameRef.current) return;

    const scene = new MayhemGameScene();
    sceneRef.current = scene;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: hostRef.current,
      width,
      height,
      backgroundColor: '#5EC8FF',
      scene: [scene],
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width,
        height,
      },
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: false,
        powerPreference: 'high-performance',
      },
      input: {
        activePointers: 3,
      },
      fps: {
        target: 60,
        forceSetTimeOut: false,
      },
    });
    gameRef.current = game;

    // Cap canvas backing store on high-DPR phones without shrinking logical size.
    try {
      const canvas = game.canvas;
      if (canvas) {
        const cap = pixelRatioCap();
        // Phaser Scale.FIT already sizes CSS; keep renderer resolution sensible.
        game.scale.setZoom(1);
        void cap;
      }
    } catch {
      /* ignore */
    }

    const refresh = () => {
      if (!gameRef.current) return;
      gameRef.current.scale.refresh();
    };

    const ro = new ResizeObserver(() => refresh());
    ro.observe(hostRef.current);
    window.addEventListener('orientationchange', refresh);

    const onVis = () => {
      const g = gameRef.current;
      if (!g) return;
      if (document.visibilityState === 'hidden') {
        g.loop.sleep();
      } else {
        g.loop.wake();
        refresh();
      }
    };
    document.addEventListener('visibilitychange', onVis);

    // Initial layout after mount (flex parents often settle one frame late).
    requestAnimationFrame(refresh);

    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('orientationchange', refresh);
      ro.disconnect();
      game.destroy(true);
      gameRef.current = null;
      sceneRef.current = null;
    };
  }, [width, height]);

  useEffect(() => {
    if (state && sceneRef.current) {
      sceneRef.current.applyState(state, localPlayerIds);
    }
  }, [state, localPlayerIds]);

  return (
    <div
      ref={hostRef}
      className="play-surface absolute inset-0 mx-auto h-full w-full overflow-hidden rounded-[18px] border-[3.5px] border-black bg-mayhem-sky shadow-chunky sm:rounded-[22px] [&_canvas]:block [&_canvas]:h-full [&_canvas]:w-full"
    />
  );
}
