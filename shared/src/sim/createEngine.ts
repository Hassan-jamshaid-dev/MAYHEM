import type { GameId } from '../types';
import { BodySwapEngine } from './BodySwapEngine';
import { BumperBrawlEngine } from './BumperBrawlEngine';
import { HexFallEngine } from './HexFallEngine';
import { PrisonEscapeEngine } from './PrisonEscapeEngine';
import type { GameEngine } from './types';

export function createEngine(gameId: GameId | string): GameEngine {
  switch (gameId) {
    case 'hex_fall':
      return new HexFallEngine();
    case 'bumper_brawl':
      return new BumperBrawlEngine();
    case 'prison_escape':
    case 'hideout': // legacy tournament history shim
      return new PrisonEscapeEngine();
    case 'body_swap':
      return new BodySwapEngine();
    default:
      return new HexFallEngine();
  }
}
