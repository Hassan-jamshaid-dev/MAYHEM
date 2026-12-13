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

/** Thin stick limb with crisp outline — Stickman Party silhouette. */
function drawStickLimb(
  g: Phaser.GameObjects.Graphics,
  pts: Pt[],
  width: number,
  fill: number,
  outline = 0x111111
) {
  if (pts.length < 2) return;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    g.lineStyle(width + 3.2, outline, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(width, fill, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  for (const p of pts) {
    g.fillStyle(outline, 1);
    g.fillCircle(p.x, p.y, width * 0.55 + 1.4);
    g.fillStyle(fill, 1);
    g.fillCircle(p.x, p.y, width * 0.55);
  }
}

/**
 * Stickman Party ninja: thin silhouettes, headbands, sash accents,
 * cartoon swords with playful arcs. Float / run / idle / land / fall reads.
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
  const accent = darken(baseCol, 0.28);
  const sash = lighten(baseCol, 0.18);
  const r = 13;
  const limbW = 3.6;
  const facing = Math.cos(angle) >= 0 ? 1 : -1;
  const float = Math.min(1.6, speed * 0.055);
  const moving = anim === 'walk' || anim === 'attack' || float > 0.16;
  const attacking = anim === 'attack' || anim === 'hit';
  const landing = squash < 0.92 && !moving && anim !== 'dead';
  const hoverPhase = time * (moving ? 6.2 + float * 2.6 : 2.8);
  const stridePhase = time * (moving ? 9.5 + float * 2.2 : 2.2);
  const breathe = Math.sin(time * 2.8) * (moving ? 0.8 : 1.8);
  const hitLean = attacking ? Math.sin(Math.min(1, hitFlash * 4 + 0.3) * Math.PI) * 14 * facing : 0;
  const death = Phaser.Math.Clamp(deathT, 0, 1);
  const fallRot = death * (facing >= 0 ? 1.35 : -1.35);
  const fallDrop = death * 22;

  const cosR = Math.cos(fallRot);
  const sinR = Math.sin(fallRot);
  const hoverLift = moving
    ? 8 + float * 5.5 + Math.sin(hoverPhase) * (3.4 + float * 2.4)
    : landing
      ? 2 + breathe * 0.2
      : 4 + breathe * 0.45;
  const driftX = moving ? Math.sin(hoverPhase * 0.7) * (1.8 + float * 1.5) : Math.sin(time * 1.3) * 0.5;
  const xf = (lx: number, ly: number): Pt => {
    const dx = lx + driftX;
    const dy = ly + fallDrop - hoverLift;
    return {
      x: x + dx * cosR - dy * sinR + hitLean * 0.12,
      y: y + dx * sinR + dy * cosR,
    };
  };

  const torsoBob = moving ? Math.sin(hoverPhase) * (2.2 + float * 1.6) : breathe * 0.6;
  const hipLocal = { x: 0, y: r * 0.35 * sy + torsoBob };
  const shoulderLocal = { x: hitLean * 0.04, y: -r * 0.55 * sy + torsoBob - breathe * 0.25 };
  const headLocal = { x: hitLean * 0.06, y: -r * 1.38 * sy + torsoBob - breathe * 0.4 };

  const hip = xf(hipLocal.x, hipLocal.y);
  const shoulder = xf(shoulderLocal.x, shoulderLocal.y);
  const head = xf(headLocal.x, headLocal.y);

  // Float-run legs: light stride while hovering (not ground plant)
  const stride = moving ? Math.sin(stridePhase) * (10 + float * 6) : Math.sin(time * 1.5) * 2.2;
  const tuck = moving ? 0.92 : 1;
  const legLen = r * 1.55 * sy * tuck * (1 - death * 0.28);
  const footLTarget = {
    x: -r * 0.28 * sx + stride * 0.55 + hitLean * 0.02,
    y: hipLocal.y + legLen + Math.abs(stride) * 0.05 + (moving ? 1.5 : 0),
  };
  const footRTarget = {
    x: r * 0.28 * sx - stride * 0.55 + hitLean * 0.02,
    y: hipLocal.y + legLen + Math.abs(stride) * 0.05 + (moving ? 1.8 : 0),
  };
  const kneeBend = 8 + float * 3 + (moving ? 5 : 2);
  const kneeL = joint(hipLocal, footLTarget, kneeBend, -1);
  const kneeR = joint(hipLocal, footRTarget, kneeBend, 1);
  const footL = xf(footLTarget.x, footLTarget.y);
  const footR = xf(footRTarget.x, footRTarget.y);
  const kL = xf(kneeL.x, kneeL.y);
  const kR = xf(kneeR.x, kneeR.y);

  const armSwing = moving ? Math.sin(stridePhase + Math.PI) * (7 + float * 5) : Math.sin(time * 1.8) * 3.5;
  const armLen = r * 1.35;
  const slashBoost = attacking ? 1.45 : 1;
  const backHandLocal = {
    x: -facing * (r * 0.95 * sx) + armSwing * 0.22,
    y: shoulderLocal.y + armLen * 0.78 + armSwing * 0.18,
  };
  const swordHandLocal = {
    x: facing * (r * 1.15 * sx + 2) - armSwing * 0.12 * slashBoost,
    y:
      shoulderLocal.y +
      armLen * 0.32 -
      armSwing * 0.32 * slashBoost -
      (attacking ? 12 : 0),
  };
  const elbowBend = 7 + float * 2;
  const elbowBack = joint(shoulderLocal, backHandLocal, elbowBend, -facing);
  const elbowSword = joint(shoulderLocal, swordHandLocal, elbowBend + 2, facing);
  const backHand = xf(backHandLocal.x, backHandLocal.y);
  const swordHand = xf(swordHandLocal.x, swordHandLocal.y);
  const eBack = xf(elbowBack.x, elbowBack.y);
  const eSword = xf(elbowSword.x, elbowSword.y);

  // Cartoon blade — playful arc from sword hand
  const bladeLen = armLen * 1.15;
  const slash = Math.sin(time * (moving ? 14 : 7) + (attacking ? 2.8 : 0)) * slashBoost;
  const tipLocal = {
    x: swordHandLocal.x + facing * (bladeLen * 0.95 + slash * 5),
    y: swordHandLocal.y - bladeLen * 0.48 + slash * 3 + (attacking ? -10 : 0),
  };
  const tip = xf(tipLocal.x, tipLocal.y);
  if (opts.outSwordTip) {
    opts.outSwordTip.x = tip.x;
    opts.outSwordTip.y = tip.y;
  }

  // Soft float shadow — shrinks as they lift
  const shadowScale = moving ? 0.68 - float * 0.1 : landing ? 1.05 : 0.92;
  g.fillStyle(0x000000, (moving ? 0.16 : 0.26) * (1 - death * 0.55));
  g.fillEllipse(
    x + hitLean * 0.15 + driftX * 0.25,
    y + r * 1.55 - death * 4,
    r * 1.55 * sx * shadowScale,
    r * 0.38 * shadowScale
  );

  const backIsLeft = facing > 0;
  if (backIsLeft) {
    drawStickLimb(g, [hip, kL, footL], limbW, col);
    drawStickLimb(g, [shoulder, eBack, backHand], limbW * 0.92, col);
  } else {
    drawStickLimb(g, [hip, kR, footR], limbW, col);
    drawStickLimb(g, [shoulder, eBack, backHand], limbW * 0.92, col);
  }

  // Slim torso stick + ninja sash wrap
  drawStickLimb(g, [shoulder, hip], limbW + 1.6, col);
  const mid = { x: (shoulder.x + hip.x) * 0.5, y: (shoulder.y + hip.y) * 0.55 };
  g.lineStyle(6.5, 0x111111, 1);
  g.lineBetween(mid.x - facing * 7, mid.y - 1, mid.x + facing * 8, mid.y + 3);
  g.lineStyle(4.2, sash, 1);
  g.lineBetween(mid.x - facing * 7, mid.y - 1, mid.x + facing * 8, mid.y + 3);
  // Sash tails
  const tailSwing = Math.sin(time * (moving ? 8 : 3.2)) * (moving ? 5 : 2.5);
  g.lineStyle(3.2, 0x111111, 1);
  g.lineBetween(mid.x - facing * 2, mid.y + 2, mid.x - facing * 10, mid.y + 10 + tailSwing);
  g.lineStyle(2.2, accent, 1);
  g.lineBetween(mid.x - facing * 2, mid.y + 2, mid.x - facing * 10, mid.y + 10 + tailSwing);

  if (backIsLeft) {
    drawStickLimb(g, [hip, kR, footR], limbW, col);
    drawStickLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  } else {
    drawStickLimb(g, [hip, kL, footL], limbW, col);
    drawStickLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  }

  // Playful swing arc ghost (local hand only)
  if (moving || attacking) {
    const arcA = Math.atan2(tip.y - swordHand.y, tip.x - swordHand.x);
    g.lineStyle(2.4, fireSword ? 0xff8c00 : lighten(baseCol, 0.45), 0.35);
    g.beginPath();
    g.arc(swordHand.x, swordHand.y, bladeLen * 0.88, arcA - 0.65, arcA + 0.4, false);
    g.strokePath();
    g.lineStyle(5, fireSword ? 0xff3b00 : 0xffffff, 0.12);
    g.beginPath();
    g.arc(swordHand.x, swordHand.y, bladeLen * 0.88, arcA - 0.55, arcA + 0.3, false);
    g.strokePath();
  }

  // Cartoon sword
  g.lineStyle(7.2, 0x111111, 1);
  g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
  if (fireSword) {
    const flicker = 0.7 + Math.sin(time * 24) * 0.3;
    for (let i = 0; i < 3; i++) {
      const t = i / 2;
      const fx = lerp(swordHand.x, tip.x, t) + Math.sin(time * 18 + i * 2) * 3.2;
      const fy = lerp(swordHand.y, tip.y, t) - 2 - Math.sin(time * 22 + i) * 2;
      g.fillStyle(i % 2 === 0 ? 0xff3b00 : 0xff8c00, 0.32 * flicker);
      g.fillCircle(fx, fy, 4.5 + (1 - t) * 3.5);
    }
    g.lineStyle(9, 0xff3b00, 0.38 * flicker);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(5.2, 0xff8c00, 0.95);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(2.8, 0xffe86a, 1);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(1.4, 0xffffff, 0.95);
    g.lineBetween(
      lerp(swordHand.x, tip.x, 0.2),
      lerp(swordHand.y, tip.y, 0.2) - 1,
      lerp(swordHand.x, tip.x, 0.9),
      lerp(swordHand.y, tip.y, 0.9) - 1
    );
  } else {
    g.lineStyle(4.2, 0xf2f6ff, 1);
    g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
    g.lineStyle(1.8, 0xffffff, 0.9);
    g.lineBetween(
      lerp(swordHand.x, tip.x, 0.12),
      lerp(swordHand.y, tip.y, 0.12) - 1.2,
      lerp(swordHand.x, tip.x, 0.88),
      lerp(swordHand.y, tip.y, 0.88) - 1.2
    );
  }

  // Hilt + guard
  const hx = swordHand.x - facing * 1.5;
  const hy = swordHand.y + 1.5;
  g.lineStyle(6.5, 0x111111, 1);
  g.lineBetween(hx - facing * 7, hy + 5, hx + facing * 6, hy - 6);
  g.lineStyle(3.6, fireSword ? 0xff6a00 : 0xffb800, 1);
  g.lineBetween(hx - facing * 7, hy + 5, hx + facing * 6, hy - 6);
  g.fillStyle(fireSword ? 0xff8c00 : 0xffd200, 1);
  g.fillCircle(hx, hy, 3.2);
  g.lineStyle(1.8, 0x111111, 1);
  g.strokeCircle(hx, hy, 3.2);

  if (fireSword) {
    g.fillStyle(0xff3b00, 0.5 + Math.sin(time * 20) * 0.2);
    g.fillCircle(tip.x, tip.y, 8);
    g.fillStyle(0xffe86a, 0.95);
    g.fillCircle(tip.x, tip.y, 4);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(tip.x, tip.y - 1.2, 2.2);
  } else {
    // Playful diamond tip
    g.fillStyle(0x111111, 1);
    g.fillCircle(tip.x, tip.y, 4.2);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(tip.x, tip.y, 2.8);
    g.fillStyle(lighten(baseCol, 0.35), 0.55);
    g.fillCircle(tip.x, tip.y, 5.5);
  }

  // Round stick head
  const hr = r * 0.72 * (1 - death * 0.1);
  g.fillStyle(0x111111, 1);
  g.fillCircle(head.x, head.y, hr + 2.2);
  g.fillStyle(col, 1);
  g.fillCircle(head.x, head.y, hr);
  g.fillStyle(lighten(col, 0.4), 0.45);
  g.fillCircle(head.x - hr * 0.28 * facing, head.y - hr * 0.28, hr * 0.28);

  // Ninja headband + flowing tails
  const bandY = head.y - hr * 0.15;
  g.lineStyle(5.5, 0x111111, 1);
  g.lineBetween(head.x - hr * 0.95, bandY, head.x + hr * 0.95, bandY);
  g.lineStyle(3.6, accent, 1);
  g.lineBetween(head.x - hr * 0.95, bandY, head.x + hr * 0.95, bandY);
  g.fillStyle(0xffd200, 1);
  g.fillCircle(head.x + facing * hr * 0.05, bandY, 2.4);
  g.lineStyle(1.5, 0x111111, 1);
  g.strokeCircle(head.x + facing * hr * 0.05, bandY, 2.4);

  const bandTail = Math.sin(time * (moving ? 9 : 3.5) + 1) * (moving ? 6 : 3);
  const tx0 = head.x - facing * hr * 0.85;
  const ty0 = bandY;
  g.lineStyle(3.8, 0x111111, 1);
  g.lineBetween(tx0, ty0, tx0 - facing * 12, ty0 + 4 + bandTail);
  g.lineBetween(tx0, ty0 + 1, tx0 - facing * 9, ty0 + 10 + bandTail * 0.7);
  g.lineStyle(2.4, accent, 1);
  g.lineBetween(tx0, ty0, tx0 - facing * 12, ty0 + 4 + bandTail);
  g.lineBetween(tx0, ty0 + 1, tx0 - facing * 9, ty0 + 10 + bandTail * 0.7);

  // Tiny eye dots for cartoon read
  if (death < 0.7) {
    g.fillStyle(0x111111, 0.9);
    g.fillCircle(head.x + facing * hr * 0.22, head.y + hr * 0.08, 1.6);
    g.fillCircle(head.x + facing * hr * 0.48, head.y + hr * 0.06, 1.4);
  }

  if (trueColorCue && highlight) {
    const tc = hexColor(trueColorCue);
    g.lineStyle(2.2, tc, 0.9);
    g.strokeCircle(head.x, head.y, hr * 0.42);
    g.fillStyle(tc, 0.4);
    g.fillCircle(head.x, head.y, hr * 0.18);
  }

  if (highlight && death < 0.85) {
    g.lineStyle(3.2, 0xffd200, 0.9);
    g.strokeCircle(x, y - r * 0.15, r * 2.05);
    g.lineStyle(1.8, 0xffe86a, 0.4);
    g.strokeCircle(x, y - r * 0.15, r * 2.28);
  }
}
