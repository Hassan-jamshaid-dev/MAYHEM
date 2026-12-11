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
      },
      render: { antialias: true },
    });
    gameRef.current = game;

    return () => {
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
      className="mx-auto w-full max-w-4xl overflow-hidden rounded-[22px] border-[3.5px] border-black bg-mayhem-sky shadow-chunky [&_canvas]:block"
    />
  );
}
