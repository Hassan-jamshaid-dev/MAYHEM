import type { GameId } from '../types';
import { BodySwapEngine } from './BodySwapEngine';
import { BumperBrawlEngine } from './BumperBrawlEngine';
import { HexFallEngine } from './HexFallEngine';
import { HideoutEngine } from './HideoutEngine';
import type { GameEngine } from './types';

export function createEngine(gameId: GameId): GameEngine {
  switch (gameId) {
    case 'hex_fall':
      return new HexFallEngine();
    case 'bumper_brawl':
      return new BumperBrawlEngine();
    case 'hideout':
      return new HideoutEngine();
    case 'body_swap':
      return new BodySwapEngine();
    default:
      return new HexFallEngine();
  }
}
