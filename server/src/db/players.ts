import {
  COSMETICS_CATALOG,
  defaultLoadout,
  getCosmeticById,
  getDefaultUnlocks,
  type GuestProfile,
  validateDisplayName,
} from '@mayhem/shared';
import { randomUUID } from 'crypto';
import { hasDatabase, pool } from './pool';

/** In-memory fallback when Postgres is unavailable */
const memory = new Map<string, GuestProfile>();

function rowToProfile(
  row: Record<string, unknown>,
  unlocked: string[]
): GuestProfile {
  return {
    id: String(row.id),
    displayName: String(row.display_name),
    coins: Number(row.coins),
    wins: Number(row.wins),
    equippedColor: String(row.equipped_color),
    equippedSkin: String(row.equipped_skin),
    equippedTrail: String(row.equipped_trail),
    equippedVictory: String(row.equipped_victory),
    unlockedCosmeticIds: unlocked,
    createdAt: new Date(String(row.created_at)).toISOString(),
    updatedAt: new Date(String(row.updated_at)).toISOString(),
  };
}

function memoryProfile(id: string, displayName: string): GuestProfile {
  const now = new Date().toISOString();
  const loadout = defaultLoadout();
  return {
    id,
    displayName,
    coins: 250,
    wins: 0,
    ...loadout,
    unlockedCosmeticIds: getDefaultUnlocks(),
    createdAt: now,
    updatedAt: now,
  };
}

export async function seedCosmetics(): Promise<void> {
  if (!pool) return;
  for (const c of COSMETICS_CATALOG) {
    await pool.query(
      `INSERT INTO cosmetics (id, name, type, price, preview, unlock_default)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO UPDATE SET name=$2, type=$3, price=$4, preview=$5, unlock_default=$6`,
      [c.id, c.name, c.type, c.price, c.preview, !!c.unlockDefault]
    );
  }
}

async function ensureDefaultUnlocks(playerId: string): Promise<void> {
  if (!pool) return;
  for (const id of getDefaultUnlocks()) {
    await pool.query(
      `INSERT INTO player_cosmetics (player_id, cosmetic_id)
       VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [playerId, id]
    );
  }
}

async function getUnlocked(playerId: string): Promise<string[]> {
  if (!pool) return getDefaultUnlocks();
  const res = await pool.query(
    `SELECT cosmetic_id FROM player_cosmetics WHERE player_id=$1`,
    [playerId]
  );
  return res.rows.map((r) => String(r.cosmetic_id));
}

export async function upsertGuest(input: {
  id?: string;
  displayName: string;
}): Promise<GuestProfile> {
  const name = validateDisplayName(input.displayName);
  if (!name) throw new Error('Invalid display name');

  const id = input.id?.trim() || randomUUID();

  if (!hasDatabase() || !pool) {
    const existing = memory.get(id);
    if (existing) {
      existing.displayName = name;
      existing.updatedAt = new Date().toISOString();
      memory.set(id, existing);
      return existing;
    }
    const created = memoryProfile(id, name);
    memory.set(id, created);
    return created;
  }

  const existing = await pool.query(`SELECT * FROM players WHERE id=$1`, [id]);
  if (existing.rows[0]) {
    const res = await pool.query(
      `UPDATE players SET display_name=$2, updated_at=NOW() WHERE id=$1 RETURNING *`,
      [id, name]
    );
    await ensureDefaultUnlocks(id);
    const unlocked = await getUnlocked(id);
    return rowToProfile(res.rows[0], unlocked);
  }

  const loadout = defaultLoadout();
  const res = await pool.query(
    `INSERT INTO players (id, display_name, equipped_color, equipped_skin, equipped_trail, equipped_victory)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [id, name, loadout.equippedColor, loadout.equippedSkin, loadout.equippedTrail, loadout.equippedVictory]
  );
  await ensureDefaultUnlocks(id);
  const unlocked = await getUnlocked(id);
  return rowToProfile(res.rows[0], unlocked);
}

export async function getGuest(id: string): Promise<GuestProfile | null> {
  if (!hasDatabase() || !pool) {
    return memory.get(id) || null;
  }
  const res = await pool.query(`SELECT * FROM players WHERE id=$1`, [id]);
  if (!res.rows[0]) return null;
  const unlocked = await getUnlocked(id);
  return rowToProfile(res.rows[0], unlocked);
}

export async function purchaseCosmetic(guestId: string, cosmeticId: string): Promise<GuestProfile> {
  const item = getCosmeticById(cosmeticId);
  if (!item) throw new Error('Unknown cosmetic');

  const guest = await getGuest(guestId);
  if (!guest) throw new Error('Guest not found');
  if (guest.unlockedCosmeticIds.includes(cosmeticId)) throw new Error('Already owned');
  if (guest.coins < item.price) throw new Error('Not enough coins');

  if (!hasDatabase() || !pool) {
    guest.coins -= item.price;
    guest.unlockedCosmeticIds = [...guest.unlockedCosmeticIds, cosmeticId];
    guest.updatedAt = new Date().toISOString();
    memory.set(guestId, guest);
    return guest;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const upd = await client.query(
      `UPDATE players SET coins = coins - $2, updated_at=NOW()
       WHERE id=$1 AND coins >= $2 RETURNING *`,
      [guestId, item.price]
    );
    if (!upd.rows[0]) throw new Error('Not enough coins');
    await client.query(
      `INSERT INTO player_cosmetics (player_id, cosmetic_id) VALUES ($1,$2) ON CONFLICT DO NOTHING`,
      [guestId, cosmeticId]
    );
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK');
    throw e;
  } finally {
    client.release();
  }

  const next = await getGuest(guestId);
  if (!next) throw new Error('Guest not found');
  return next;
}

export async function equipCosmetic(guestId: string, cosmeticId: string): Promise<GuestProfile> {
  const item = getCosmeticById(cosmeticId);
  if (!item) throw new Error('Unknown cosmetic');

  const guest = await getGuest(guestId);
  if (!guest) throw new Error('Guest not found');
  if (!guest.unlockedCosmeticIds.includes(cosmeticId)) throw new Error('Not unlocked');

  const column =
    item.type === 'color'
      ? 'equipped_color'
      : item.type === 'skin'
        ? 'equipped_skin'
        : item.type === 'trail'
          ? 'equipped_trail'
          : 'equipped_victory';

  if (!hasDatabase() || !pool) {
    if (item.type === 'color') guest.equippedColor = cosmeticId;
    if (item.type === 'skin') guest.equippedSkin = cosmeticId;
    if (item.type === 'trail') guest.equippedTrail = cosmeticId;
    if (item.type === 'victory') guest.equippedVictory = cosmeticId;
    guest.updatedAt = new Date().toISOString();
    memory.set(guestId, guest);
    return guest;
  }

  await pool.query(`UPDATE players SET ${column}=$2, updated_at=NOW() WHERE id=$1`, [
    guestId,
    cosmeticId,
  ]);
  const next = await getGuest(guestId);
  if (!next) throw new Error('Guest not found');
  return next;
}

export async function awardCoins(guestId: string, coins: number, win = false): Promise<void> {
  if (coins <= 0 && !win) return;
  if (!hasDatabase() || !pool) {
    const g = memory.get(guestId);
    if (!g) return;
    g.coins += Math.max(0, coins);
    if (win) g.wins += 1;
    g.updatedAt = new Date().toISOString();
    return;
  }
  await pool.query(
    `UPDATE players SET coins = coins + $2, wins = wins + $3, updated_at=NOW() WHERE id=$1`,
    [guestId, Math.max(0, coins), win ? 1 : 0]
  );
}

export async function recordMatch(data: {
  id: string;
  mode: string;
  gameIds: string[];
  playerIds: string[];
  standings: unknown;
}): Promise<void> {
  if (!pool) return;
  await pool.query(
    `INSERT INTO matches (id, mode, game_ids, player_ids, standings) VALUES ($1,$2,$3,$4,$5)
     ON CONFLICT DO NOTHING`,
    [data.id, data.mode, data.gameIds, data.playerIds, JSON.stringify(data.standings)]
  );
}
