import { useEffect, useRef } from 'react';
import type { GameStateSnapshot } from '@mayhem/shared';
import { HexFallScene } from './HexFallScene';

interface Props {
  state: GameStateSnapshot | null;
  localPlayerIds?: string[];
  /** Offline local multiplayer: high overview camera for all players on one screen. */
  overviewCamera?: boolean;
  width?: number;
  height?: number;
}

/**
 * Dedicated React + Three.js play surface for Hex Fall.
 * Shared HexFallEngine remains source of truth; this canvas renders + interpolates.
 */
export default function HexFall3D({
  state,
  localPlayerIds = [],
  overviewCamera = false,
  width = 960,
  height = 600,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HexFallScene | null>(null);
  const rafRef = useRef<number>(0);
  const pausedRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = hostRef.current;
    if (!canvas || !host) return;

    const scene = new HexFallScene(canvas, width, height);
    sceneRef.current = scene;
    scene.setLocalPlayers(localPlayerIds);
    scene.setOverviewCamera(overviewCamera);

    let alive = true;
    const loop = () => {
      if (!alive) return;
      if (!pausedRef.current) scene.tick();
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);

    const onResize = () => {
      const rect = host.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(200, Math.floor(rect.height || w * (height / width)));
      scene.resize(w, h);
    };
    onResize();
    const ro = new ResizeObserver(onResize);
    ro.observe(host);
    window.addEventListener('orientationchange', onResize);

    const onVis = () => {
      pausedRef.current = document.visibilityState === 'hidden';
      if (!pausedRef.current) onResize();
    };
    document.addEventListener('visibilitychange', onVis);

    return () => {
      alive = false;
      cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('orientationchange', onResize);
      ro.disconnect();
      scene.dispose();
      sceneRef.current = null;
    };
    // Intentionally mount once; size via ResizeObserver
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    sceneRef.current?.setLocalPlayers(localPlayerIds);
  }, [localPlayerIds]);

  useEffect(() => {
    sceneRef.current?.setOverviewCamera(overviewCamera);
  }, [overviewCamera]);

  useEffect(() => {
    if (state && sceneRef.current) {
      sceneRef.current.applyState(state);
    }
  }, [state]);

  return (
    <div
      ref={hostRef}
      className="play-surface absolute inset-0 mx-auto h-full w-full overflow-hidden rounded-[18px] border-[3.5px] border-black bg-[#5EC8FF] shadow-chunky sm:rounded-[26px]"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
