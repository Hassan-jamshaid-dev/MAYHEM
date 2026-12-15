import { PRISON_ESCAPE_DURATION_SEC } from '../constants';
import {
  PE_BEAM_HALF_WIDTH,
  PE_BEAM_LENGTH,
  PE_BODY_RADIUS,
  PE_CAPTURE_TIME_SEC,
  PE_GUARD_COLORS,
  PE_GUARD_SPEED,
  PE_INTERACT_RADIUS,
  PE_PICKUP_RADIUS,
  PE_PRISONER_COLORS,
  PE_PRISONER_SPEED,
  PE_VAULT_INSERT_RADIUS,
  PE_VAULT_PAD,
  buildPrisonLayout,
  canMoveTo,
  peExitPads,
  peKeyHandOffset,
  peKeySpawnSets,
  peObjectiveText,
  peSpawns,
  peTeamCounts,
  peVaultPos,
  pointInBeam,
  type PrisonEscapeBeam,
  type PrisonEscapeCapture,
  type PrisonEscapeKey,
} from '../games/prisonEscape';
import type { GameStateSnapshot, PlayerInput, RoomPhase } from '../types';
import { createEmptyInput } from '../messages';
import type { GameEngine, SimPlayer } from './types';
import { toPlayerSnapshot } from './types';

type PeEvent =
  | { type: 'key_pickup'; playerId: string; keyId: string }
  | { type: 'key_insert'; playerId: string; keyId: string; inserted: number }
  | { type: 'vault_unlock' }
  | { type: 'capture'; prisonerId: string; guardId: string }
  | { type: 'escape'; playerId: string }
  | { type: 'keys_relocated' };

/**
 * PRISON ESCAPE — asymmetric team chase.
 * Prisoners collect 3 keys → insert at vault → reach EXIT.
 * Guards scan with forward beams that penetrate walls/crates (no LOS block).
 * Capture charges over PE_CAPTURE_TIME_SEC continuous time in beam.
 * Movement reads held-key input every tick (left/right/up/down booleans) —
 * never impulse/one-shot; client polls a held Set online + offline.
 */
export class PrisonEscapeEngine implements GameEngine {
  readonly gameId = 'prison_escape' as const;
  private players: SimPlayer[] = [];
  private grid: number[][] = [];
  private timeLeft = PRISON_ESCAPE_DURATION_SEC;
  private finished = false;
  private seed = 0;
  private keys: PrisonEscapeKey[] = [];
  private vault = { x: 0, y: 0, inserted: 0, unlocked: false };
  private exits: Array<{ x: number; y: number; r: number }> = [];
  private captures = new Map<string, { guardId: string; progress: number }>();
  private keySpawnSetIndex = 0;
  private pendingInteract = new Set<string>();
  private events: PeEvent[] = [];
  private winnerTeam: 'prisoners' | 'guards' | null = null;
  private prisonerSpawnPoints: Array<{ x: number; y: number }> = [];
  private guardSpawnPoints: Array<{ x: number; y: number }> = [];

  init(players: SimPlayer[], seed: number, durationSec: number): void {
    this.seed = seed;
    this.grid = buildPrisonLayout();
    this.timeLeft = durationSec;
    this.finished = false;
    this.captures.clear();
    this.pendingInteract.clear();
    this.events = [];
    this.winnerTeam = null;
    this.keySpawnSetIndex = 0;
    this.vault = { ...peVaultPos(this.grid), inserted: 0, unlocked: false };
    this.exits = peExitPads(this.grid);

    const spawns = peSpawns(this.grid);
    this.prisonerSpawnPoints = spawns.prisoners;
    this.guardSpawnPoints = spawns.guards;

    const n = players.length;
    const teams = peTeamCounts(n);
    // Deterministic seat order from seed
    const order = players.map((_, i) => i);
    let s = seed >>> 0;
    for (let i = order.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const guardSlots = new Set(order.slice(0, teams.guards));

    let prisonerSlot = 0;
    let guardSlot = 0;
    this.players = players.map((p, i) => {
      const isGuard = guardSlots.has(i);
      const role = isGuard ? 'guard' : 'prisoner';
      const color = isGuard
        ? PE_GUARD_COLORS[guardSlot % PE_GUARD_COLORS.length]
        : PE_PRISONER_COLORS[prisonerSlot % PE_PRISONER_COLORS.length];
      const spawn = isGuard
        ? this.guardSpawnPoints[guardSlot % this.guardSpawnPoints.length]
        : this.prisonerSpawnPoints[prisonerSlot % this.prisonerSpawnPoints.length];
      if (isGuard) guardSlot++;
      else prisonerSlot++;
      return {
        ...p,
        input: createEmptyInput(),
        alive: true,
        eliminated: false,
        score: 0,
        place: 0,
        cooldown: 0,
        role,
        color,
        x: spawn.x,
        y: spawn.y,
        vx: 0,
        vy: 0,
        // Face toward center vault
        angle: Math.atan2(this.vault.y - spawn.y, this.vault.x - spawn.x),
      };
    });

    this.spawnKeys(0);
  }

  setInput(playerId: string, input: PlayerInput): void {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || !p.alive) return;
    const prev = p.input.action;
    p.input = { ...input };
    if (input.action && !prev) this.pendingInteract.add(playerId);
  }

  update(dt: number): void {
    if (this.finished) return;
    this.events = [];
    this.timeLeft = Math.max(0, this.timeLeft - dt);

    for (const p of this.players) {
      if (!p.alive) continue;
      this.movePlayer(p, dt);
    }

    // Walk-over auto pickup + auto vault insert (smooth chase — no interact spam)
    for (const p of this.players) {
      if (!p.alive || p.role !== 'prisoner') continue;
      this.autoKeyActions(p.id);
    }

    // Interact still works as vault-insert fallback
    for (const id of this.pendingInteract) {
      this.tryInteract(id);
    }
    this.pendingInteract.clear();

    this.updateCaptures(dt);
    this.checkEscape();

    if (this.timeLeft <= 0 && !this.finished) {
      this.winnerTeam = 'guards';
      this.finish();
    }
  }

  /** Continuous held-key move with substeps + soft corner slide (less sticky). */
  private movePlayer(p: SimPlayer, dt: number) {
    let dx = 0;
    let dy = 0;
    // Held booleans from client poll — stay true every tick while key is down.
    if (p.input.left) dx -= 1;
    if (p.input.right) dx += 1;
    if (p.input.up) dy -= 1;
    if (p.input.down) dy += 1;
    const speed = p.role === 'guard' ? PE_GUARD_SPEED : PE_PRISONER_SPEED;
    if (!(dx || dy)) {
      p.vx = 0;
      p.vy = 0;
      return;
    }
    const len = Math.hypot(dx, dy) || 1;
    const mx = (dx / len) * speed * dt;
    const my = (dy / len) * speed * dt;
    const steps = Math.max(1, Math.ceil(Math.hypot(mx, my) / 4));
    const sx = mx / steps;
    const sy = my / steps;
    for (let i = 0; i < steps; i++) {
      this.trySlideStep(p, sx, sy);
    }
    p.vx = (dx / len) * speed;
    p.vy = (dy / len) * speed;
    p.angle = Math.atan2(dy, dx);
  }

  private trySlideStep(p: SimPlayer, mx: number, my: number) {
    const r = PE_BODY_RADIUS;
    if (canMoveTo(this.grid, p.x + mx, p.y + my, r)) {
      p.x += mx;
      p.y += my;
      return;
    }
    // Axis-independent slide: a blocked axis must NEVER cancel the free axis.
    const x0 = p.x;
    const y0 = p.y;
    if (mx !== 0 && canMoveTo(this.grid, p.x + mx, p.y, r)) {
      p.x += mx;
    } else if (mx !== 0) {
      for (const nudge of [-6, 6, -12, 12, -18, 18, -26, 26]) {
        if (canMoveTo(this.grid, p.x + mx, p.y + nudge * 0.4, r * 0.78)) {
          p.x += mx;
          p.y += nudge * 0.36;
          break;
        }
      }
    }
    if (my !== 0 && canMoveTo(this.grid, p.x, p.y + my, r)) {
      p.y += my;
    } else if (my !== 0) {
      for (const nudge of [-6, 6, -12, 12, -18, 18, -26, 26]) {
        if (canMoveTo(this.grid, p.x + nudge * 0.4, p.y + my, r * 0.78)) {
          p.y += my;
          p.x += nudge * 0.36;
          break;
        }
      }
    }
    // Corner glue: micro-probe so held keys don't flatline on crate corners
    if (p.x === x0 && p.y === y0) {
      if (mx !== 0 && canMoveTo(this.grid, p.x + Math.sign(mx) * 3.2, p.y, r * 0.72)) {
        p.x += Math.sign(mx) * 3.2;
      }
      if (my !== 0 && canMoveTo(this.grid, p.x, p.y + Math.sign(my) * 3.2, r * 0.72)) {
        p.y += Math.sign(my) * 3.2;
      }
    }
  }

  /** Auto walk-over pickup; auto-insert when close to vault while carrying. */
  private autoKeyActions(playerId: string) {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || p.role !== 'prisoner' || !p.alive) return;

    const carrying = this.keys.find((k) => k.state === 'carried' && k.carrierId === p.id);
    if (carrying) {
      const dist = Math.hypot(p.x - this.vault.x, p.y - this.vault.y);
      if (dist <= PE_VAULT_INSERT_RADIUS) {
        this.insertKey(p, carrying);
      }
      return;
    }

    let best: PrisonEscapeKey | null = null;
    let bestDist = PE_PICKUP_RADIUS;
    for (const key of this.keys) {
      if (key.state !== 'ground') continue;
      const d = Math.hypot(p.x - key.x, p.y - key.y);
      if (d < bestDist) {
        bestDist = d;
        best = key;
      }
    }
    if (best && best.state === 'ground') {
      best.state = 'carried';
      best.carrierId = p.id;
      this.events.push({ type: 'key_pickup', playerId: p.id, keyId: best.id });
      p.score += 1;
    }
  }

  private insertKey(p: SimPlayer, carrying: PrisonEscapeKey) {
    carrying.state = 'inserted';
    carrying.carrierId = undefined;
    this.vault.inserted = this.keys.filter((k) => k.state === 'inserted').length;
    this.events.push({
      type: 'key_insert',
      playerId: p.id,
      keyId: carrying.id,
      inserted: this.vault.inserted,
    });
    p.score += 3;
    if (this.vault.inserted >= 3 && !this.vault.unlocked) {
      this.vault.unlocked = true;
      this.events.push({ type: 'vault_unlock' });
    }
  }

  private spawnKeys(setIndex: number) {
    const sets = peKeySpawnSets();
    const set = sets[setIndex % sets.length];
    this.keySpawnSetIndex = setIndex % sets.length;
    // Preserve inserted keys; reset ground/carried
    const inserted = this.keys.filter((k) => k.state === 'inserted');
    const needed = 3 - inserted.length;
    const fresh: PrisonEscapeKey[] = [];
    for (let i = 0; i < needed; i++) {
      const pos = set[i] || set[0];
      fresh.push({
        id: `key_${inserted.length + i}`,
        x: pos.x,
        y: pos.y,
        state: 'ground',
      });
    }
    // Keep stable ids for inserted
    this.keys = [
      ...inserted.map((k, i) => ({ ...k, id: `key_ins_${i}` })),
      ...fresh,
    ];
  }

  /** Manual interact: vault insert only (pickup is walk-over). */
  private tryInteract(playerId: string) {
    const p = this.players.find((x) => x.id === playerId);
    if (!p || p.role !== 'prisoner' || !p.alive) return;

    const carrying = this.keys.find((k) => k.state === 'carried' && k.carrierId === p.id);
    if (!carrying) return;

    const dist = Math.hypot(p.x - this.vault.x, p.y - this.vault.y);
    if (dist <= PE_INTERACT_RADIUS * 1.4) {
      this.insertKey(p, carrying);
    }
  }

  private updateCaptures(dt: number) {
    const guards = this.players.filter((p) => p.role === 'guard' && p.alive);
    const prisoners = this.players.filter((p) => p.role === 'prisoner' && p.alive);
    const stillInBeam = new Set<string>();
    const instant = PE_CAPTURE_TIME_SEC <= 0;
    const step = instant ? 1 : dt / PE_CAPTURE_TIME_SEC;

    for (const g of guards) {
      for (const pr of prisoners) {
        if (
          pointInBeam(
            pr.x,
            pr.y,
            g.x,
            g.y,
            g.angle,
            PE_BEAM_LENGTH,
            PE_BEAM_HALF_WIDTH
          )
        ) {
          stillInBeam.add(pr.id);
          if (instant) {
            this.captures.set(pr.id, { guardId: g.id, progress: 1 });
            continue;
          }
          const cur = this.captures.get(pr.id);
          if (cur && cur.guardId === g.id) {
            cur.progress = Math.min(1, cur.progress + step);
          } else if (!cur || cur.progress <= 0) {
            this.captures.set(pr.id, { guardId: g.id, progress: step });
          } else if (cur.guardId !== g.id) {
            // Different guard: keep accumulating if already in progress with another, or switch
            cur.progress = Math.min(1, cur.progress + step);
            cur.guardId = g.id;
          }
        }
      }
    }

    // Leave beam → progress clears; full charge → capture (walls never interrupt LOS)
    for (const [pid, cap] of [...this.captures.entries()]) {
      if (!stillInBeam.has(pid)) {
        this.captures.delete(pid);
        continue;
      }
      if (cap.progress >= 1) {
        this.doCapture(pid, cap.guardId);
      }
    }
  }

  private doCapture(prisonerId: string, guardId: string) {
    const pr = this.players.find((p) => p.id === prisonerId);
    if (!pr || pr.role !== 'prisoner') return;
    this.captures.delete(prisonerId);
    this.events.push({ type: 'capture', prisonerId, guardId });

    // Drop carried key — relocate all loose keys to a new obvious set
    for (const key of this.keys) {
      if (key.state === 'carried' && key.carrierId === prisonerId) {
        key.state = 'ground';
        key.carrierId = undefined;
      }
    }

    // Fair respawn: cycle through prisoner pads (not name-length hash)
    const idx =
      (this.players.filter((p) => p.role === 'prisoner').findIndex((p) => p.id === prisonerId) +
        Math.floor(this.timeLeft * 3)) %
      Math.max(1, this.prisonerSpawnPoints.length);
    const spawn = this.prisonerSpawnPoints[idx] || this.prisonerSpawnPoints[0];
    pr.x = spawn.x;
    pr.y = spawn.y;
    pr.vx = 0;
    pr.vy = 0;
    pr.angle = Math.atan2(this.vault.y - spawn.y, this.vault.x - spawn.x);

    this.relocateLooseKeys();
    const guard = this.players.find((p) => p.id === guardId);
    if (guard) guard.score += 2;
  }

  private relocateLooseKeys() {
    const inserted = this.keys.filter((k) => k.state === 'inserted');
    const nextSet = (this.keySpawnSetIndex + 1) % peKeySpawnSets().length;
    const set = peKeySpawnSets()[nextSet];
    this.keySpawnSetIndex = nextSet;
    const looseCount = 3 - inserted.length;
    const fresh: PrisonEscapeKey[] = [];
    for (let i = 0; i < looseCount; i++) {
      const pos = set[i] || set[0];
      fresh.push({
        id: `key_${Date.now() % 100000}_${i}`,
        x: pos.x,
        y: pos.y,
        state: 'ground',
      });
    }
    this.keys = [...inserted, ...fresh];
    this.events.push({ type: 'keys_relocated' });
  }

  private checkEscape() {
    if (!this.vault.unlocked || this.finished) return;
    for (const p of this.players) {
      if (p.role !== 'prisoner' || !p.alive) continue;
      for (const ex of this.exits) {
        if (Math.hypot(p.x - ex.x, p.y - ex.y) <= ex.r) {
          this.events.push({ type: 'escape', playerId: p.id });
          this.winnerTeam = 'prisoners';
          p.score += 10;
          this.finish();
          return;
        }
      }
    }
  }

  private finish() {
    this.finished = true;
    const prisoners = this.players.filter((p) => p.role === 'prisoner');
    const guards = this.players.filter((p) => p.role === 'guard');
    if (this.winnerTeam === 'prisoners') {
      prisoners.forEach((p, i) => {
        p.place = i + 1;
        p.score += 10;
      });
      guards.forEach((p, i) => {
        p.place = prisoners.length + 1 + i;
      });
    } else {
      guards.forEach((p, i) => {
        p.place = i + 1;
        p.score += 10;
      });
      prisoners.forEach((p, i) => {
        p.place = guards.length + 1 + i;
      });
    }
  }

  isFinished() {
    return this.finished;
  }

  getPlacements() {
    return [...this.players]
      .sort((a, b) => a.place - b.place)
      .map((p) => ({
        id: p.id,
        guestId: p.guestId,
        displayName: p.displayName,
        place: p.place || 99,
        score: p.score,
      }));
  }

  getSnapshot(tick: number, phase: RoomPhase): GameStateSnapshot {
    // Sync carried key to carrier hand (render also attaches to stick arm)
    for (const key of this.keys) {
      if (key.state === 'carried' && key.carrierId) {
        const carrier = this.players.find((p) => p.id === key.carrierId);
        if (carrier) {
          const hand = peKeyHandOffset(carrier.angle ?? 0);
          key.x = carrier.x + hand.x;
          key.y = carrier.y + hand.y;
        }
      }
    }

    const beams: PrisonEscapeBeam[] = this.players
      .filter((p) => p.role === 'guard' && p.alive)
      .map((g) => ({
        guardId: g.id,
        x: g.x,
        y: g.y,
        angle: g.angle,
        length: PE_BEAM_LENGTH,
        halfWidth: PE_BEAM_HALF_WIDTH,
      }));

    const captureList: PrisonEscapeCapture[] = [...this.captures.entries()].map(
      ([prisonerId, c]) => ({
        prisonerId,
        guardId: c.guardId,
        progress: c.progress,
      })
    );

    const localCarry = this.keys.some((k) => k.state === 'carried');
    const prisoners = this.players.filter((p) => p.role === 'prisoner');
    const prisonersAlive = prisoners.filter((p) => p.alive).length;

    return {
      gameId: this.gameId,
      tick,
      timeLeft: this.timeLeft,
      phase,
      players: this.players.map(toPlayerSnapshot),
      seed: this.seed,
      entities: {
        grid: this.grid,
        keys: this.keys.map((k) => ({ ...k })),
        vault: { ...this.vault },
        exits: this.exits.map((e) => ({ ...e })),
        beams,
        captures: captureList,
        prisonersAlive,
        prisonersTotal: prisoners.length,
        keysInserted: this.vault.inserted,
        keysTotal: 3,
        unlocked: this.vault.unlocked,
        winnerTeam: this.winnerTeam,
        objective: peObjectiveText({
          inserted: this.vault.inserted,
          unlocked: this.vault.unlocked,
          carrying: localCarry,
        }),
        events: this.events.map((e) => ({ ...e })),
        vaultPad: PE_VAULT_PAD,
      },
    };
  }
}
