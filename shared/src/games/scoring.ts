import { COINS_PARTICIPATION, COINS_PER_PLACE, TOURNAMENT_POINTS } from '../constants';

export function placementPoints(place: number): number {
  return TOURNAMENT_POINTS[place - 1] ?? 0;
}

export function coinsForPlace(place: number, playerCount: number): number {
  if (place < 1 || place > playerCount) return COINS_PARTICIPATION;
  return COINS_PER_PLACE[place - 1] ?? COINS_PARTICIPATION;
}

export function rankByScore(scores: Array<{ id: string; score: number }>): Array<{ id: string; score: number; place: number }> {
  const sorted = [...scores].sort((a, b) => b.score - a.score);
  return sorted.map((s, i) => ({ ...s, place: i + 1 }));
}
