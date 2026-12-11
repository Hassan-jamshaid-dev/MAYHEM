import { Router } from 'express';
import { COSMETICS_CATALOG, GAME_IDS, GAME_META, type DailyChallenge, type GameId } from '@mayhem/shared';
import {
  equipCosmetic,
  getGuest,
  purchaseCosmetic,
  seedCosmetics,
  upsertGuest,
} from '../db/players';

export const apiRouter = Router();

apiRouter.post('/guest', async (req, res) => {
  try {
    const { id, displayName } = req.body || {};
    if (typeof displayName !== 'string') {
      res.status(400).json({ error: 'displayName required' });
      return;
    }
    const profile = await upsertGuest({
      id: typeof id === 'string' ? id : undefined,
      displayName,
    });
    res.json(profile);
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : 'Bad request' });
  }
});

apiRouter.get('/guest/:id', async (req, res) => {
  try {
    const profile = await getGuest(req.params.id);
    if (!profile) {
      res.status(404).json({ error: 'Not found' });
      return;
    }
    res.json(profile);
  } catch (e) {
    res.status(500).json({ error: e instanceof Error ? e.message : 'Error' });
  }
});

apiRouter.get('/shop/catalog', (_req, res) => {
  res.json({ items: COSMETICS_CATALOG });
});

apiRouter.post('/shop/purchase', async (req, res) => {
  try {
    const { guestId, cosmeticId } = req.body || {};
    if (typeof guestId !== 'string' || typeof cosmeticId !== 'string') {
      res.status(400).json({ error: 'guestId and cosmeticId required' });
      return;
    }
    const profile = await purchaseCosmetic(guestId, cosmeticId);
    res.json(profile);
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : 'Purchase failed' });
  }
});

apiRouter.post('/shop/equip', async (req, res) => {
  try {
    const { guestId, cosmeticId } = req.body || {};
    if (typeof guestId !== 'string' || typeof cosmeticId !== 'string') {
      res.status(400).json({ error: 'guestId and cosmeticId required' });
      return;
    }
    const profile = await equipCosmetic(guestId, cosmeticId);
    res.json(profile);
  } catch (e) {
    res.status(400).json({ error: e instanceof Error ? e.message : 'Equip failed' });
  }
});

function dailySeed(dateStr: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

apiRouter.get('/daily', (_req, res) => {
  const date = new Date().toISOString().slice(0, 10);
  const seed = dailySeed(date);
  const gameId = GAME_IDS[seed % GAME_IDS.length] as GameId;
  const challenge: DailyChallenge = {
    date,
    gameId,
    seed,
    description: `Today everyone plays ${GAME_META[gameId].name} with seed ${seed}`,
  };
  res.json(challenge);
});

export async function initApiData(): Promise<void> {
  try {
    await seedCosmetics();
  } catch (e) {
    console.warn('[api] cosmetics seed skipped', e);
  }
}
