/**
 * Offline bot decisions — pure input from game state (no render coupling).
 * Sticky objectives, edge-triggered actions, stable jitter — not idle wander.
 */
import {
  createEmptyInput,
  type GameId,
  type GameStateSnapshot,
  type PlayerInput,
  type PlayerStateSnapshot,
} from '@mayhem/shared';

export type BotMemory = {
  /** Sticky chase target id */
  targetId?: string;
  /** Seconds until we may retarget */
  retargetIn?: number;
  /** Edge dodge bias for Hex Fall */
  dodgeAngle?: number;
  /** Last action edge — force false next tick after pulse */
  actionWasDown?: boolean;
  /** One-shot action pulse this tick */
  pulseAction?: boolean;
};

export type BotSeat = {
  memory: BotMemory;
};

export type BotContext = {
  gameId: GameId;
  state: GameStateSnapshot;
  selfId: string;
  memory: BotMemory;
  dt: number;
  seed: number;
};

function hash01(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function empty(): PlayerInput {
  return createEmptyInput();
}

function seatSeed(ctx: BotContext): number {
  // Stable per-seat noise — NOT tick (avoids mid-chase vibration)
  let h = 0;
  for (let i = 0; i < ctx.selfId.length; i++) h = (h * 31 + ctx.selfId.charCodeAt(i)) | 0;
  return ctx.seed + h * 17;
}

function aimToward(
  self: PlayerStateSnapshot,
  tx: number,
  ty: number,
  opts?: { action?: boolean; action2?: boolean; jitter?: number; jitterAmt?: number }
): PlayerInput {
  const input = empty();
  let dx = tx - self.x;
  let dy = ty - self.y;
  const j = opts?.jitter ?? 0;
  const amt = opts?.jitterAmt ?? 10;
  if (j) {
    dx += (hash01(j) - 0.5) * amt;
    dy += (hash01(j * 1.7 + 3.1) - 0.5) * amt;
  }
  const dead = 6;
  if (dx < -dead) input.left = true;
  if (dx > dead) input.right = true;
  if (dy < -dead) input.up = true;
  if (dy > dead) input.down = true;
  if (opts?.action) input.action = true;
  if (opts?.action2) input.action2 = true;
  return input;
}

function nearest(
  self: PlayerStateSnapshot,
  others: PlayerStateSnapshot[],
  pred?: (p: PlayerStateSnapshot) => boolean
): PlayerStateSnapshot | null {
  let best: PlayerStateSnapshot | null = null;
  let bestD = Infinity;
  for (const o of others) {
    if (o.id === self.id || !o.alive) continue;
    if (pred && !pred(o)) continue;
    const d = Math.hypot(o.x - self.x, o.y - self.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return best;
}

function tickMemory(mem: BotMemory, dt: number) {
  if (mem.retargetIn != null) {
    mem.retargetIn = Math.max(0, mem.retargetIn - dt);
  }
  // Clear one-shot pulse after it was consumed last tick
  if (mem.actionWasDown && !mem.pulseAction) {
    mem.actionWasDown = false;
  }
  mem.pulseAction = false;
}

/** Rising-edge action: true for one tick when want becomes true */
function pulseAction(mem: BotMemory, want: boolean): boolean {
  if (want && !mem.actionWasDown) {
    mem.actionWasDown = true;
    mem.pulseAction = true;
    return true;
  }
  if (!want) mem.actionWasDown = false;
  return false;
}

function stickyTarget(
  mem: BotMemory,
  candidates: string[],
  fallbackMs = 1.4,
  seat = 1
): string | undefined {
  if (mem.targetId && candidates.includes(mem.targetId) && (mem.retargetIn ?? 0) > 0) {
    return mem.targetId;
  }
  if (!candidates.length) {
    mem.targetId = undefined;
    return undefined;
  }
  // Prefer keeping current if still valid
  if (mem.targetId && candidates.includes(mem.targetId)) {
    mem.retargetIn = fallbackMs;
    return mem.targetId;
  }
  const pick =
    candidates[
      Math.floor(hash01(seat * 19.7 + candidates.length * 3.1) * candidates.length) %
        candidates.length
    ];
  mem.targetId = pick;
  mem.retargetIn = fallbackMs + hash01(seat + pick.length) * 0.8;
  return pick;
}

export function decideBotInput(ctx: BotContext): PlayerInput {
  const self = ctx.state.players.find((p) => p.id === ctx.selfId);
  if (!self || !self.alive) return empty();
  tickMemory(ctx.memory, ctx.dt);

  switch (ctx.gameId) {
    case 'prison_escape':
      return botPrisonEscape(ctx, self);
    case 'body_swap':
      return botBodySwap(ctx, self);
    case 'hex_fall':
      return botHexFall(ctx, self);
    case 'king_of_the_hill':
      return botKoth(ctx, self);
    case 'bumper_brawl':
      return botBumper(ctx, self);
    default:
      return empty();
  }
}

function botPrisonEscape(ctx: BotContext, self: PlayerStateSnapshot): PlayerInput {
  const ent = ctx.state.entities as {
    keys?: Array<{ id: string; x: number; y: number; state: string; carrierId?: string }>;
    vault?: { x: number; y: number; inserted: number; unlocked: boolean };
    exits?: Array<{ x: number; y: number; r: number }>;
    captures?: Array<{ prisonerId: string; guardId: string; progress: number }>;
    beams?: Array<{ guardId: string; prisonerId?: string }>;
  };
  const keys = ent.keys || [];
  const vault = ent.vault;
  const exits = ent.exits || [];
  const captures = ent.captures || [];
  const isGuard = self.role === 'guard';
  const jitter = seatSeed(ctx);

  if (isGuard) {
    // Prefer prisoner currently being scanned, then nearest to vault/exit, else nearest
    const scanning = captures
      .filter((c) => c.progress > 0)
      .sort((a, b) => b.progress - a.progress)[0];
    let prey =
      (scanning && ctx.state.players.find((p) => p.id === scanning.prisonerId && p.alive)) ||
      null;

    if (!prey) {
      const prisoners = ctx.state.players.filter((p) => p.alive && p.role === 'prisoner');
      let bestScore = Infinity;
      for (const p of prisoners) {
        const toVault = vault ? Math.hypot(p.x - vault.x, p.y - vault.y) : 200;
        const toExit = exits.length
          ? Math.min(...exits.map((e) => Math.hypot(p.x - e.x, p.y - e.y)))
          : 200;
        const toSelf = Math.hypot(p.x - self.x, p.y - self.y);
        const score = toSelf * 0.45 + Math.min(toVault, toExit) * 0.55;
        if (score < bestScore) {
          bestScore = score;
          prey = p;
        }
      }
    }
    if (!prey) prey = nearest(self, ctx.state.players, (p) => p.role === 'prisoner');
    if (!prey) return empty();

    // Strafe: aim slightly beside prey so beam stays on them instead of ramming through
    const ang = Math.atan2(prey.y - self.y, prey.x - self.x);
    const side = hash01(jitter) > 0.5 ? 1 : -1;
    const dist = Math.hypot(prey.x - self.x, prey.y - self.y);
    const standoff = dist < 70 ? 48 : 28;
    const tx = prey.x - Math.cos(ang) * standoff + Math.cos(ang + Math.PI / 2) * side * 22;
    const ty = prey.y - Math.sin(ang) * standoff + Math.sin(ang + Math.PI / 2) * side * 22;
    return aimToward(self, tx, ty, { jitter, jitterAmt: 6 });
  }

  // Prisoner: flee as soon as beam touches (any progress)
  const cap = captures.find((c) => c.prisonerId === self.id);
  if (cap && cap.progress > 0) {
    const guard = ctx.state.players.find((p) => p.id === cap.guardId);
    if (guard) {
      const fx = self.x + (self.x - guard.x) * 1.4;
      const fy = self.y + (self.y - guard.y) * 1.4;
      // Bias toward nearest exit / open space when heavily scanned
      if (cap.progress > 0.4 && exits.length) {
        let best = exits[0];
        let bestD = Infinity;
        for (const e of exits) {
          const d = Math.hypot(e.x - self.x, e.y - self.y);
          if (d < bestD) {
            bestD = d;
            best = e;
          }
        }
        return aimToward(
          self,
          self.x + (best.x - self.x) * 0.35 + (self.x - guard.x),
          self.y + (best.y - self.y) * 0.35 + (self.y - guard.y),
          { jitter, jitterAmt: 8 }
        );
      }
      return aimToward(self, fx, fy, { jitter, jitterAmt: 8 });
    }
  }

  const carrying = keys.find((k) => k.state === 'carried' && k.carrierId === self.id);
  if (carrying && vault && !vault.unlocked) {
    // Pickup/insert are automatic — don't hold action
    return aimToward(self, vault.x, vault.y, { jitter, jitterAmt: 4 });
  }
  if (vault?.unlocked && exits.length) {
    let best = exits[0];
    let bestD = Infinity;
    for (const e of exits) {
      const d = Math.hypot(e.x - self.x, e.y - self.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return aimToward(self, best.x, best.y, { jitter, jitterAmt: 4 });
  }

  const ground = keys.filter((k) => k.state === 'ground');
  if (ground.length) {
    // Sticky per-bot key claim so multiple prisoners don't stack on one key
    const claimed = stickyTarget(
      ctx.memory,
      ground.map((k) => k.id),
      2.2,
      seatSeed(ctx)
    );
    const key = ground.find((k) => k.id === claimed) || ground[0];
    // Prefer unclaimed nearest if sticky expired
    let best = key;
    if (!claimed || (ctx.memory.retargetIn ?? 0) <= 0) {
      let bestD = Infinity;
      for (const k of ground) {
        const d = Math.hypot(k.x - self.x, k.y - self.y);
        // Slight bias by seat so bots spread
        const bias = hash01(seatSeed(ctx) + k.id.length) * 40;
        if (d + bias < bestD) {
          bestD = d + bias;
          best = k;
        }
      }
      ctx.memory.targetId = best.id;
      ctx.memory.retargetIn = 1.8;
    }
    return aimToward(self, best.x, best.y, { jitter, jitterAmt: 5 });
  }

  if (vault) return aimToward(self, vault.x, vault.y, { jitter, jitterAmt: 4 });
  return empty();
}

function botBodySwap(ctx: BotContext, self: PlayerStateSnapshot): PlayerInput {
  const bubbles =
    (ctx.state.entities.bubbles as Array<{ x: number; y: number }> | undefined) || [];
  const foe = nearest(self, ctx.state.players);
  const fireBuff = (self as PlayerStateSnapshot & { fireBuff?: number }).fireBuff ?? 0;
  const jitter = seatSeed(ctx);

  if (fireBuff <= 0 && bubbles.length) {
    let best = bubbles[0];
    let bestD = Infinity;
    for (const b of bubbles) {
      const d = Math.hypot(b.x - self.x, b.y - self.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (bestD < 160) {
      return aimToward(self, best.x, best.y, { jitter, jitterAmt: 6 });
    }
  }
  if (!foe) return empty();

  // Bias aim slightly toward foe head (above) when in sword range
  const dist = Math.hypot(foe.x - self.x, foe.y - self.y);
  const aimY = dist < 70 ? foe.y - 18 : foe.y;
  const wantSwap = dist < 90 && (self.cooldown ?? 0) <= 0.05;
  return aimToward(self, foe.x, aimY, {
    action: pulseAction(ctx.memory, wantSwap),
    jitter,
    jitterAmt: 6,
  });
}

function botHexFall(ctx: BotContext, self: PlayerStateSnapshot): PlayerInput {
  const tiles =
    (ctx.state.entities.tiles as Array<{
      id?: string;
      x: number;
      y: number;
      solid: boolean;
      layer: number;
      fallingAt: number | null;
    }> | undefined) || [];
  const elapsedMs = (ctx.state.entities.elapsedMs as number) || 0;
  const layer = (self as PlayerStateSnapshot & { layer?: number }).layer ?? 0;
  const jitter = seatSeed(ctx);

  const safe = tiles.filter(
    (t) =>
      t.solid &&
      t.layer === layer &&
      (t.fallingAt == null || t.fallingAt - elapsedMs > 450)
  );

  let tx = 0;
  let ty = 0;
  if (safe.length) {
    let best = safe[0];
    let bestScore = Infinity;
    for (const t of safe) {
      const toCenter = Math.hypot(t.x, t.y);
      const toSelf = Math.hypot(t.x - self.x, t.y - self.y);
      const fallSoon =
        t.fallingAt != null ? Math.max(0, 1 - (t.fallingAt - elapsedMs) / 1100) : 0;
      // Crowding: other players near this tile
      let crowd = 0;
      for (const p of ctx.state.players) {
        if (p.id === self.id || !p.alive) continue;
        if (Math.hypot(p.x - t.x, p.y - t.y) < 36) crowd += 1;
      }
      const score = toCenter * 0.5 + toSelf * 0.35 + fallSoon * 80 + crowd * 28;
      if (score < bestScore) {
        bestScore = score;
        best = t;
      }
    }
    tx = best.x;
    ty = best.y;
  }

  const rival = nearest(self, ctx.state.players);
  if (rival) {
    const d = Math.hypot(rival.x - self.x, rival.y - self.y);
    if (d < 48) {
      if (ctx.memory.dodgeAngle == null) {
        ctx.memory.dodgeAngle = hash01(jitter) * Math.PI * 2;
      }
      const a = ctx.memory.dodgeAngle;
      tx += Math.cos(a) * 36 + (self.x - rival.x) * 0.5;
      ty += Math.sin(a) * 36 + (self.y - rival.y) * 0.5;
    } else {
      ctx.memory.dodgeAngle = undefined;
    }
  }

  return aimToward(self, tx, ty, { jitter, jitterAmt: 5 });
}

function botKoth(ctx: BotContext, self: PlayerStateSnapshot): PlayerInput {
  if (self.role === 'respawning') return empty();
  const ent = ctx.state.entities as {
    hillRadius?: number;
    arenaRadius?: number;
    onHill?: string[];
  };
  const hillR = ent.hillRadius ?? 58;
  const arenaR = ent.arenaRadius ?? 268;
  const onHill = Math.hypot(self.x, self.y) <= hillR;
  const rival = nearest(self, ctx.state.players, (p) => p.role !== 'respawning');
  const jitter = seatSeed(ctx);
  const cooldownReady = (self.cooldown ?? 0) <= 0.02;

  // Safe dash: only if dash vector keeps us inside ~85% of arena
  const dashSafe = (towardX: number, towardY: number) => {
    const dx = towardX - self.x;
    const dy = towardY - self.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = self.x + (dx / len) * 55;
    const ny = self.y + (dy / len) * 55;
    return Math.hypot(nx, ny) < arenaR * 0.82;
  };

  if (!onHill) {
    const wantDash =
      !!rival &&
      Math.hypot(rival.x - self.x, rival.y - self.y) < 70 &&
      cooldownReady &&
      dashSafe(0, 0);
    return aimToward(self, 0, 0, {
      action: pulseAction(ctx.memory, wantDash),
      jitter,
      jitterAmt: 5,
    });
  }

  const rivalOnHill = rival && Math.hypot(rival.x, rival.y) <= hillR;
  if (rival && rivalOnHill) {
    // Bump rival outward (away from center), not into the crown
    const outAng = Math.atan2(rival.y, rival.x);
    const tx = rival.x + Math.cos(outAng) * 30;
    const ty = rival.y + Math.sin(outAng) * 30;
    const d = Math.hypot(rival.x - self.x, rival.y - self.y);
    const wantDash = d < 72 && cooldownReady && dashSafe(tx, ty);
    return aimToward(self, tx, ty, {
      action: pulseAction(ctx.memory, wantDash),
      jitter,
      jitterAmt: 4,
    });
  }

  if (rival) {
    const d = Math.hypot(rival.x - self.x, rival.y - self.y);
    if (d < 100) {
      const wantDash = d < 72 && cooldownReady && dashSafe(rival.x, rival.y);
      return aimToward(self, rival.x, rival.y, {
        action: pulseAction(ctx.memory, wantDash),
        jitter,
        jitterAmt: 4,
      });
    }
  }

  // Alone on hill — stand still (hold the crown)
  return empty();
}

function botBumper(ctx: BotContext, self: PlayerStateSnapshot): PlayerInput {
  const ent = ctx.state.entities as { arenaRadius?: number };
  const arenaR = ent.arenaRadius ?? 210;
  const rival = nearest(self, ctx.state.players);
  const face = self.angle || 0;
  const fx = Math.cos(face);
  const fy = Math.sin(face);
  const rim = Math.hypot(self.x, self.y);
  const vx = (self as PlayerStateSnapshot & { vx?: number }).vx ?? 0;
  const vy = (self as PlayerStateSnapshot & { vy?: number }).vy ?? 0;
  const input = empty();

  // Lookahead: if facing ray exits arena soon, brake + steer inward
  const look = 55;
  const futureX = self.x + fx * look + vx * 0.08;
  const futureY = self.y + fy * look + vy * 0.08;
  const futureRim = Math.hypot(futureX, futureY);
  const danger = futureRim > arenaR * 0.78 || rim > arenaR * 0.82;

  if (!rival) {
    if (danger) {
      // Steer to center
      const toC = Math.atan2(-self.y, -self.x);
      let diff = toC - face;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (diff > 0.15) input.right = true;
      else if (diff < -0.15) input.left = true;
      input.action = true;
      if (rim < arenaR * 0.55) input.up = true;
      return input;
    }
    return aimToward(self, 0, 0);
  }

  // Ram: push rival toward rim — approach from center side of rival
  const rivalRimAng = Math.atan2(rival.y, rival.x);
  const approachX = rival.x - Math.cos(rivalRimAng) * 28;
  const approachY = rival.y - Math.sin(rivalRimAng) * 28;
  const dx = approachX - self.x;
  const dy = approachY - self.y;
  const cross = fx * dy - fy * dx;
  if (cross > 8) input.right = true;
  else if (cross < -8) input.left = true;

  const along = fx * dx + fy * dy;
  if (danger) {
    input.action = true;
    // Steer hard toward center
    const toC = Math.atan2(-self.y, -self.x);
    let diff = toC - face;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (diff > 0.1) input.right = true;
    else if (diff < -0.1) input.left = true;
    if (along > 40 && rim < arenaR * 0.7) input.up = true;
    else input.up = false;
  } else if (along > 0) {
    input.up = true;
  } else {
    input.down = true;
  }

  // Brake if rival behind and we're near rim
  if (rim > arenaR * 0.72 && along < 0) {
    input.action = true;
    input.up = false;
  }

  return input;
}
