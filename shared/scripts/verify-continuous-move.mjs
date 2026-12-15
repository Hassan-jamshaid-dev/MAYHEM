/**
 * Hold-key continuous motion check for Prison Escape + Body Swap.
 *
 * Places the player on a clear runway and holds one axis. Asserts every
 * sim tick advances ≈ speed*dt with no mid-hold flatline (the original
 * failure mode). Stops before walls/arena edges so boundary clamps are
 * not counted as input bugs.
 */
import {
  BODY_SWAP_ARENA_H,
  BODY_SWAP_ARENA_W,
  BODY_SWAP_PLAYER_RADIUS,
  BODY_SWAP_SPEED,
  OFFLINE_TICK_MS,
  PE_BODY_RADIUS,
  PE_PRISONER_SPEED,
  canMoveTo,
  createEmptyInput,
  createEngine,
} from '../dist/index.js';

const DT = OFFLINE_TICK_MS / 1000;
/** Long enough to catch mid-hold stutter; short enough to fit arenas. */
const HOLD_SEC = 1.25;
const TICKS = Math.round(HOLD_SEC / DT);

function makePlayers(n = 2) {
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`,
    guestId: `g${i + 1}`,
    displayName: `P${i + 1}`,
    color: '#0095FF',
    skin: 'skin_classic',
    trail: 'trail_none',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    angle: 0,
    alive: true,
    eliminated: false,
    cooldown: 0,
    score: 0,
    place: 0,
    input: createEmptyInput(),
  }));
}

function hold(dir) {
  const input = createEmptyInput();
  input[dir] = true;
  return input;
}

function forcePos(engine, id, x, y, extra = {}) {
  const players = engine.players;
  const p = players.find((pl) => pl.id === id);
  if (!p) throw new Error(`missing player ${id}`);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  Object.assign(p, extra);
  return p;
}

function runContinuous(opts) {
  const { gameId, expectedSpeed, place, dir, canContinue } = opts;
  const engine = createEngine(gameId);
  engine.init(makePlayers(2), 42, 120);
  forcePos(engine, 'p1', place.x, place.y, place.extra || {});

  let prevX = place.x;
  let prevY = place.y;
  let flatStreak = 0;
  let maxFlat = 0;
  let movedTicks = 0;
  let totalDist = 0;
  let ticksRun = 0;
  const minStep = expectedSpeed * DT * 0.85; // allow tiny float error only
  const expectedStep = expectedSpeed * DT;

  for (let t = 1; t <= TICKS; t++) {
    const p = engine.players.find((pl) => pl.id === 'p1');
    if (!canContinue(p, engine)) break;

    engine.setInput('p1', hold(dir));
    engine.update(DT);
    ticksRun += 1;

    const d = Math.hypot(p.x - prevX, p.y - prevY);
    totalDist += d;
    if (d < minStep) {
      flatStreak += 1;
      maxFlat = Math.max(maxFlat, flatStreak);
    } else {
      flatStreak = 0;
      movedTicks += 1;
    }
    prevX = p.x;
    prevY = p.y;
  }

  const expectedDist = expectedSpeed * ticksRun * DT;
  const ratio = expectedDist > 0 ? totalDist / expectedDist : 0;
  return {
    gameId,
    dir,
    ticksRun,
    movedTicks,
    totalDist: +totalDist.toFixed(2),
    expectedDist: +expectedDist.toFixed(2),
    expectedStep: +expectedStep.toFixed(4),
    maxFlat,
    ratio: +ratio.toFixed(4),
    final: { x: +prevX.toFixed(2), y: +prevY.toFixed(2) },
    // Continuous: almost every tick moved, never flatline streak, dist ≈ speed*t
    ok:
      ticksRun >= Math.floor(TICKS * 0.9) &&
      movedTicks === ticksRun &&
      maxFlat === 0 &&
      ratio > 0.95 &&
      ratio < 1.05,
  };
}

function findPeRunway() {
  const engine = createEngine('prison_escape');
  engine.init(makePlayers(2), 42, 120);
  const grid = engine.getSnapshot(0, 'playing').entities.grid;
  const r = PE_BODY_RADIUS;
  const need = PE_PRISONER_SPEED * HOLD_SEC + 40;
  let best = null;
  for (let y = 60; y < 520; y += 20) {
    for (let x = 40; x < 500; x += 20) {
      if (!canMoveTo(grid, x, y, r)) continue;
      let run = 0;
      for (let xx = x; xx < x + need + 80; xx += 4) {
        if (!canMoveTo(grid, xx, y, r)) break;
        run = xx - x;
      }
      if (run >= need && (!best || run > best.run)) best = { x, y, run };
    }
  }
  if (!best) throw new Error('no PE runway long enough for hold test');
  return best;
}

const pePad = findPeRunway();
const pe = runContinuous({
  gameId: 'prison_escape',
  expectedSpeed: PE_PRISONER_SPEED,
  place: { x: pePad.x, y: pePad.y, extra: { role: 'prisoner' } },
  dir: 'right',
  canContinue: (p, engine) => {
    const grid = engine.getSnapshot(0, 'playing').entities.grid;
    // Look ahead one step — stop before wall so clamp isn't a false fail
    return canMoveTo(grid, p.x + PE_PRISONER_SPEED * DT * 1.5, p.y, PE_BODY_RADIUS);
  },
});

// Body Swap: horizontal lane clear of boards (boards sit near y≈118–128, 240, 348–352)
const bsStartX = BODY_SWAP_PLAYER_RADIUS + 8;
const bsY = 200;
const bs = runContinuous({
  gameId: 'body_swap',
  expectedSpeed: BODY_SWAP_SPEED,
  place: { x: bsStartX, y: bsY },
  dir: 'right',
  canContinue: (p) => p.x + BODY_SWAP_SPEED * DT * 1.5 < BODY_SWAP_ARENA_W - BODY_SWAP_PLAYER_RADIUS - 2,
});

console.log(
  JSON.stringify(
    {
      OFFLINE_TICK_MS,
      HOLD_SEC,
      peRunway: pePad,
      pe,
      bs,
      arena: { w: BODY_SWAP_ARENA_W, h: BODY_SWAP_ARENA_H },
    },
    null,
    2
  )
);

if (!pe.ok || !bs.ok) {
  console.error('FAIL: continuous held-key motion flatlined or too weak');
  process.exit(1);
}
console.log('PASS: continuous motion under held keys for PE + Body Swap');
