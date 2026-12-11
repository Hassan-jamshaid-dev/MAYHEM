import { pool, hasDatabase } from './pool';

export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  coins INTEGER NOT NULL DEFAULT 250,
  wins INTEGER NOT NULL DEFAULT 0,
  equipped_color TEXT NOT NULL DEFAULT 'color_blue',
  equipped_skin TEXT NOT NULL DEFAULT 'skin_classic',
  equipped_trail TEXT NOT NULL DEFAULT 'trail_none',
  equipped_victory TEXT NOT NULL DEFAULT 'victory_wave',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS cosmetics (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  price INTEGER NOT NULL,
  preview TEXT NOT NULL,
  unlock_default BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS player_cosmetics (
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  cosmetic_id TEXT NOT NULL REFERENCES cosmetics(id) ON DELETE CASCADE,
  unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (player_id, cosmetic_id)
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL,
  game_ids TEXT[] NOT NULL,
  player_ids TEXT[] NOT NULL,
  standings JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`;

export async function migrate(): Promise<void> {
  if (!hasDatabase() || !pool) {
    console.warn('[db] DATABASE_URL not set — skipping migrate (in-memory store)');
    return;
  }
  await pool.query(SCHEMA_SQL);
  console.log('[db] schema ready');
}

if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
