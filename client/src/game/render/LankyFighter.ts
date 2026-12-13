import Phaser from 'phaser';

export type FighterAnim = 'idle' | 'walk' | 'hit' | 'dead' | 'attack';

export type FighterDrawOpts = {
  x: number;
  y: number;
  /** Painted/outer color (hex string). */
  color: string;
  /** Facing angle in radians. */
  angle: number;
  /** Local player highlight ring. */
  highlight: boolean;
  squash: number;
  hitFlash: number;
  /** World-space speed magnitude for float intensity. */
  speed: number;
  time: number;
  anim: FighterAnim;
  /** 0–1 death progress (0 = standing, 1 = flat). */
  deathT?: number;
  /** Subtle true-color cue — local player only. */
  trueColorCue?: string | null;
  /** Sword tip world position out-param for trails/FX. */
  outSwordTip?: { x: number; y: number };
  /** Fire-sword buff — molten blade + ember glow. */
  fireSword?: boolean;
};

type Pt = { x: number; y: number };

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function darken(col: number, amount: number) {
  const r = Math.max(0, ((col >> 16) & 0xff) * (1 - amount));
  const g = Math.max(0, ((col >> 8) & 0xff) * (1 - amount));
  const b = Math.max(0, (col & 0xff) * (1 - amount));
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

function lighten(col: number, amount: number) {
  const r = Math.min(255, ((col >> 16) & 0xff) + (255 - ((col >> 16) & 0xff)) * amount);
  const g = Math.min(255, ((col >> 8) & 0xff) + (255 - ((col >> 8) & 0xff)) * amount);
  const b = Math.min(255, (col & 0xff) + (255 - (col & 0xff)) * amount);
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}

function joint(a: Pt, b: Pt, bend: number, side: number): Pt {
  const mx = (a.x + b.x) * 0.5;
  const my = (a.y + b.y) * 0.5;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * bend * side;
  const ny = (dx / len) * bend * side;
  return { x: mx + nx, y: my + ny };
}

/** Volumetric capsule limb — outline + fill + highlight for toy plastic read. */
function drawCapsuleLimb(
  g: Phaser.GameObjects.Graphics,
  pts: Pt[],
  width: number,
  fill: number,
  outline = 0x111111
) {
  if (pts.length < 2) return;
  const hi = lighten(fill, 0.35);
  const sh = darken(fill, 0.22);
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    g.lineStyle(width + 4.2, outline, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(width, fill, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(width * 0.38, hi, 0.55);
    g.lineBetween(a.x - 1.2, a.y - 1.4, b.x - 1.2, b.y - 1.4);
  }
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const r = i === 0 || i === pts.length - 1 ? width * 0.62 : width * 0.58;
    g.fillStyle(outline, 1);
    g.fillCircle(p.x, p.y, r + 1.8);
    g.fillStyle(fill, 1);
    g.fillCircle(p.x, p.y, r);
    g.fillStyle(hi, 0.45);
    g.fillCircle(p.x - r * 0.28, p.y - r * 0.3, r * 0.35);
    if (i > 0 && i < pts.length - 1) {
      g.fillStyle(sh, 0.25);
      g.fillCircle(p.x + r * 0.2, p.y + r * 0.25, r * 0.3);
    }
  }
}

/**
 * Fall Guys / Stumble Guys energy: chunky bean-lanky fighters that
 * hover/float (no foot-run gait) with readable sword arcs + fire buffs.
 */
export function drawLankyFighter(g: Phaser.GameObjects.Graphics, opts: FighterDrawOpts) {
  const {
    x,
    y,
    color,
    angle,
    highlight,
    squash,
    hitFlash,
    speed,
    time,
    anim,
    deathT = 0,
    trueColorCue,
    fireSword = false,
  } = opts;

  const sy = squash;
  const sx = 2 - squash;
  const baseCol = hexColor(color);
  const col = hitFlash > 0.05 ? 0xffffff : baseCol;
  const r = 16;
  const limbW = Math.max(5.4, r * 0.48);
  const facing = Math.cos(angle) >= 0 ? 1 : -1;
  // Float intensity from speed — soft hover, not a run cycle.
  const float = Math.min(1.55, speed * 0.055);
  const moving = anim === 'walk' || anim === 'attack' || float > 0.16;
  const attacking = anim === 'attack' || anim === 'hit';
  const hoverPhase = time * (moving ? 5.2 + float * 2.4 : 2.6);
  const driftPhase = time * (moving ? 3.4 + float * 1.2 : 1.6);
  const breathe = Math.sin(time * 2.6) * (moving ? 1.1 : 2.2);
  const hitLean = attacking ? Math.sin(Math.min(1, hitFlash * 4 + 0.3) * Math.PI) * 12 * facing : 0;
  const death = Phaser.Math.Clamp(deathT, 0, 1);
  const fallRot = death * (facing >= 0 ? 1.2 : -1.2);
  const fallDrop = death * 20;

  const cosR = Math.cos(fallRot);
  const sinR = Math.sin(fallRot);
  // Lift the whole figure off the ground while hovering.
  const hoverLift = moving ? 7 + float * 5 + Math.sin(hoverPhase) * (3.2 + float * 2.2) : breathe * 0.35;
  const driftX = moving ? Math.sin(driftPhase * 0.85) * (1.6 + float * 1.4) : Math.sin(time * 1.2) * 0.6;
  const xf = (lx: number, ly: number): Pt => {
    const dx = lx + driftX;
    const dy = ly + fallDrop - hoverLift;
    return {
      x: x + dx * cosR - dy * sinR + hitLean * 0.15,
      y: y + dx * sinR + dy * cosR,
    };
  };

  const torsoBob = moving ? Math.sin(hoverPhase) * (2.8 + float * 1.8) : breathe;
  const hipLocal = { x: 0, y: r * 0.22 * sy + torsoBob };
  const shoulderLocal = { x: hitLean * 0.05, y: -r * 0.68 * sy + torsoBob - breathe * 0.35 };
  const headLocal = { x: hitLean * 0.08, y: -r * 1.48 * sy + torsoBob - breathe * 0.55 };

  const hip = xf(hipLocal.x, hipLocal.y);
  const shoulder = xf(shoulderLocal.x, shoulderLocal.y);
  const head = xf(headLocal.x, headLocal.y);

  // Belly mass (bean silhouette between hip/shoulder)
  const belly = xf(hitLean * 0.03, (hipLocal.y + shoulderLocal.y) * 0.55);

  // Dangling float legs — soft pendulum, no stride / foot plant.
  const dangle = moving ? Math.sin(hoverPhase * 0.9) * (5 + float * 4) : Math.sin(time * 1.4) * 2.2;
  const tuck = moving ? 0.88 : 1;
  const legLen = r * 1.78 * sy * tuck * (1 - death * 0.25);
  const footLY = hipLocal.y + legLen;
  const footLTarget = {
    x: -r * 0.42 * sx + dangle * 0.35 + hitLean * 0.02,
    y: footLY + Math.abs(dangle) * 0.04 + (moving ? 2 + float * 1.5 : 0),
  };
  const footRTarget = {
    x: r * 0.42 * sx - dangle * 0.35 + hitLean * 0.02,
    y: footLY + Math.abs(dangle) * 0.04 + (moving ? 2.4 + float * 1.2 : 0),
  };
  const kneeBend = 14 + float * 4 + (moving ? 6 : 3);
  const kneeL = joint(hipLocal, footLTarget, kneeBend, -1);
  const kneeR = joint(hipLocal, footRTarget, kneeBend, 1);
  const footL = xf(footLTarget.x, footLTarget.y);
  const footR = xf(footRTarget.x, footRTarget.y);
  const kL = xf(kneeL.x, kneeL.y);
  const kR = xf(kneeR.x, kneeR.y);

  const armSwing = moving ? Math.sin(driftPhase + Math.PI * 0.5) * (6 + float * 5) : Math.sin(time * 1.7) * 4.5;
  const armLen = r * 1.62;
  const slashBoost = attacking ? 1.35 : 1;
  const backHandLocal = {
    x: -facing * (r * 1.1 * sx) + armSwing * 0.18,
    y: shoulderLocal.y + armLen * 0.74 + armSwing * 0.22,
  };
  const swordHandLocal = {
    x: facing * (r * 1.35 * sx + 3) - armSwing * 0.1 * slashBoost,
    y:
      shoulderLocal.y +
      armLen * 0.38 -
      armSwing * 0.28 * slashBoost -
      (attacking ? 10 : 0),
  };
  const elbowBend = 12 + float * 3;
  const elbowBack = joint(shoulderLocal, backHandLocal, elbowBend, -facing);
  const elbowSword = joint(shoulderLocal, swordHandLocal, elbowBend + 3, facing);
  const backHand = xf(backHandLocal.x, backHandLocal.y);
  const swordHand = xf(swordHandLocal.x, swordHandLocal.y);
  const eBack = xf(elbowBack.x, elbowBack.y);
  const eSword = xf(elbowSword.x, elbowSword.y);

  // Individual blade ≈ arm length — held from the sword hand only (never spans to foe).
  const bladeLen = armLen;
  const slash = Math.sin(time * (moving ? 12 : 6.5) + (attacking ? 2.4 : 0)) * slashBoost;
  const tipLocal = {
    x: swordHandLocal.x + facing * (bladeLen * 0.9 + slash * 4),
    y: swordHandLocal.y - bladeLen * 0.42 + slash * 2.5 + (attacking ? -8 : 0),
  };
  const tip = xf(tipLocal.x, tipLocal.y);
  if (opts.outSwordTip) {
    opts.outSwordTip.x = tip.x;
    opts.outSwordTip.y = tip.y;
  }

  // Soft hover shadow — shrinks/fades as they lift (not foot-plant dust).
  const shadowScale = moving ? 0.72 - float * 0.08 : 1;
  g.fillStyle(0x000000, (moving ? 0.18 : 0.3) * (1 - death * 0.5));
  g.fillEllipse(
    x + hitLean * 0.2 + driftX * 0.3,
    y + r * 1.78 - death * 4,
    r * 1.85 * sx * shadowScale,
    r * 0.48 * shadowScale
  );

  const backIsLeft = facing > 0;
  if (backIsLeft) {
    drawCapsuleLimb(g, [hip, kL, footL], limbW, col);
    drawCapsuleLimb(g, [shoulder, eBack, backHand], limbW * 0.9, col);
  } else {
    drawCapsuleLimb(g, [hip, kR, footR], limbW, col);
    drawCapsuleLimb(g, [shoulder, eBack, backHand], limbW * 0.9, col);
  }

  // Chunky torso: capsule + belly ball
  drawCapsuleLimb(g, [shoulder, hip], limbW + 2.4, col);
  g.fillStyle(0x111111, 1);
  g.fillCircle(belly.x, belly.y, limbW * 0.95 + 2);
  g.fillStyle(col, 1);
  g.fillCircle(belly.x, belly.y, limbW * 0.95);
  g.fillStyle(lighten(col, 0.4), 0.4);
  g.fillCircle(belly.x - 3, belly.y - 4, limbW * 0.35);

  if (backIsLeft) {
    drawCapsuleLimb(g, [hip, kR, footR], limbW, col);
    drawCapsuleLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  } else {
    drawCapsuleLimb(g, [hip, kL, footL], limbW, col);
    drawCapsuleLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  }

  // Sword arc ghost (readability) — short arc around this fighter's hand only
  if (moving || attacking) {
    const arcA = Math.atan2(tip.y - swordHand.y, tip.x - swordHand.x);
    g.lineStyle(2.2, fireSword ? 0xff8c00 : 0xffffff, 0.28);
    g.beginPath();
    g.arc(swordHand.x, swordHand.y, bladeLen * 0.85, arcA - 0.55, arcA + 0.35, false);
    g.strokePath();
  }

  // Blade — single weapon from this hand to tip (never drawn toward another player)
  g.lineStyle(8.5, 0x111111, 1);
  g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
  if (fireSword) {
    const flicker = 0.7 + Math.sin(time * 24) * 0.3;
    // Flame envelope (capped for frame cost)
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const fx = lerp(swordHand.x, tip.x, t) + Math.sin(time * 18 + i * 2) * 3.5;
      const fy = lerp(swordHand.y, tip.y, t) - 2 - Math.sin(time * 22 + i) * 2;
      g.fillStyle(i % 2 === 0 ? 0xff3b00 : 0xff8c00, 0.35 * flicker);
      g.fillCircle(fx, fy, 5 + (1 - t) * 4);
    }
    g.lineStyle(11, 0xff3b00, 0.4 * flicker);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(6.2, 0xff8c00, 0.95);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(3.2, 0xffe86a, 1);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(1.6, 0xffffff, 0.95);
    g.lineBetween(
      lerp(swordHand.x, tip.x, 0.2),
      lerp(swordHand.y, tip.y, 0.2) - 1,
      lerp(swordHand.x, tip.x, 0.9),
      lerp(swordHand.y, tip.y, 0.9) - 1
    );
  } else {
    g.lineStyle(5.0, 0xe8eef8, 1);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(2.0, 0xffffff, 0.85);
    g.lineBetween(
      lerp(swordHand.x, tip.x, 0.12),
      lerp(swordHand.y, tip.y, 0.12) - 1.4,
      lerp(swordHand.x, tip.x, 0.88),
      lerp(swordHand.y, tip.y, 0.88) - 1.4
    );
  }

  // Gold hilt
  const hx = swordHand.x - facing * 2;
  const hy = swordHand.y + 2;
  g.lineStyle(7.5, 0x111111, 1);
  g.lineBetween(hx - facing * 8, hy + 6, hx + facing * 7, hy - 7);
  g.lineStyle(4.2, fireSword ? 0xff6a00 : 0xffb800, 1);
  g.lineBetween(hx - facing * 8, hy + 6, hx + facing * 7, hy - 7);
  g.fillStyle(fireSword ? 0xff8c00 : 0xffd200, 1);
  g.fillCircle(hx, hy, 3.8);
  g.lineStyle(2, 0x111111, 1);
  g.strokeCircle(hx, hy, 3.8);

  if (fireSword) {
    g.fillStyle(0xff3b00, 0.5 + Math.sin(time * 20) * 0.2);
    g.fillCircle(tip.x, tip.y, 10);
    g.fillStyle(0xffe86a, 0.95);
    g.fillCircle(tip.x, tip.y, 5);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(tip.x, tip.y - 1.5, 2.6);
  } else {
    g.fillStyle(0xffffff, 0.95);
    g.fillCircle(tip.x, tip.y, 3);
    g.fillStyle(0xffe86a, 0.5);
    g.fillCircle(tip.x, tip.y, 6.5);
  }

  // Oversized bean head
  const hr = r * 0.92 * (1 - death * 0.08);
  g.fillStyle(0x111111, 1);
  g.fillCircle(head.x, head.y, hr + 2.8);
  g.fillStyle(col, 1);
  g.fillCircle(head.x, head.y, hr);
  g.fillStyle(lighten(col, 0.45), 0.55);
  g.fillCircle(head.x - hr * 0.32 * facing, head.y - hr * 0.3, hr * 0.32);
  g.fillStyle(0xffffff, 0.22);
  g.fillCircle(head.x + hr * 0.2 * facing, head.y + hr * 0.2, hr * 0.16);

  if (trueColorCue && highlight) {
    const tc = hexColor(trueColorCue);
    g.lineStyle(2.6, tc, 0.9);
    g.strokeCircle(head.x, head.y, hr * 0.44);
    g.fillStyle(tc, 0.4);
    g.fillCircle(head.x, head.y, hr * 0.2);
  }

  if (highlight && death < 0.85) {
    g.lineStyle(4, 0xffd200, 0.95);
    g.strokeCircle(x, y - r * 0.2, r * 2.2);
    g.lineStyle(2.2, 0xffe86a, 0.45);
    g.strokeCircle(x, y - r * 0.2, r * 2.45);
  }
}
