import Phaser from 'phaser';

export type FighterAnim = 'idle' | 'walk' | 'hit' | 'dead';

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
  /** World-space speed magnitude for gait intensity. */
  speed: number;
  time: number;
  anim: FighterAnim;
  /** 0–1 death progress (0 = standing, 1 = flat). */
  deathT?: number;
  /** Subtle true-color cue — local player only. */
  trueColorCue?: string | null;
  /** Sword tip world position out-param for trails/FX. */
  outSwordTip?: { x: number; y: number };
};

type Pt = { x: number; y: number };

function hexColor(c: string) {
  return Phaser.Display.Color.HexStringToColor(c).color;
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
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

function drawThickLimb(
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
    g.lineStyle(width + 3.4, outline, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
    g.lineStyle(width, fill, 1);
    g.lineBetween(a.x, a.y, b.x, b.y);
  }
  // joint balls for readability
  for (let i = 1; i < pts.length - 1; i++) {
    const p = pts[i];
    g.fillStyle(outline, 1);
    g.fillCircle(p.x, p.y, width * 0.55 + 1.6);
    g.fillStyle(fill, 1);
    g.fillCircle(p.x, p.y, width * 0.55);
  }
}

/**
 * Truly lanky articulated stick fighter: shoulder/elbow/hip/knee,
 * fluid walk, idle breathe, hit lean, death collapse, sword arc.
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
  } = opts;

  const sy = squash;
  const sx = 2 - squash;
  const col = hitFlash > 0.05 ? 0xffffff : hexColor(color);
  const r = 14;
  const limbW = Math.max(4.2, r * 0.42);
  const facing = Math.cos(angle) >= 0 ? 1 : -1;
  const run = Math.min(1.55, speed * 0.075);
  const moving = anim === 'walk' || run > 0.18;
  const phase = time * (moving ? 8.2 + run * 5.5 : 2.4);
  const breathe = anim === 'idle' || !moving ? Math.sin(time * 2.6) * 1.8 : 0;
  const hitLean = anim === 'hit' ? Math.sin(Math.min(1, hitFlash * 4) * Math.PI) * 10 * facing : 0;
  const death = Phaser.Math.Clamp(deathT, 0, 1);
  const fallRot = death * (facing >= 0 ? 1.15 : -1.15);
  const fallDrop = death * 18;

  const cosR = Math.cos(fallRot);
  const sinR = Math.sin(fallRot);
  const xf = (lx: number, ly: number): Pt => {
    const dx = lx;
    const dy = ly + fallDrop;
    return {
      x: x + dx * cosR - dy * sinR + hitLean * 0.15,
      y: y + dx * sinR + dy * cosR,
    };
  };

  const torsoBob = moving ? Math.sin(phase * 2) * (2.2 + run * 1.4) : breathe;
  const hipLocal = { x: 0, y: r * 0.18 * sy + torsoBob };
  const shoulderLocal = { x: hitLean * 0.05, y: -r * 0.72 * sy + torsoBob - breathe * 0.35 };
  const headLocal = { x: hitLean * 0.08, y: -r * 1.55 * sy + torsoBob - breathe * 0.5 };

  const hip = xf(hipLocal.x, hipLocal.y);
  const shoulder = xf(shoulderLocal.x, shoulderLocal.y);
  const head = xf(headLocal.x, headLocal.y);

  // Legs — long, opposite phase, knee bends
  const legSwing = moving ? Math.sin(phase) * (14 + run * 11) : Math.sin(time * 1.4) * 3;
  const legLen = r * 1.72 * sy * (1 - death * 0.25);
  const footLY = hipLocal.y + legLen;
  const footRY = hipLocal.y + legLen;
  const footLTarget = {
    x: -r * 0.52 * sx + legSwing * 0.55 + hitLean * 0.02,
    y: footLY + Math.abs(legSwing) * 0.06,
  };
  const footRTarget = {
    x: r * 0.52 * sx - legSwing * 0.55 + hitLean * 0.02,
    y: footRY + Math.abs(legSwing) * 0.06,
  };
  const kneeBend = 10 + run * 8 + (moving ? Math.abs(Math.sin(phase)) * 6 : 4);
  const kneeL = joint(hipLocal, footLTarget, kneeBend, -1);
  const kneeR = joint(hipLocal, footRTarget, kneeBend, 1);
  const footL = xf(footLTarget.x, footLTarget.y);
  const footR = xf(footRTarget.x, footRTarget.y);
  const kL = xf(kneeL.x, kneeL.y);
  const kR = xf(kneeR.x, kneeR.y);

  // Arms — opposite to legs; sword arm leads facing
  const armSwing = moving ? Math.sin(phase + Math.PI) * (16 + run * 12) : Math.sin(time * 1.7) * 4;
  const armLen = r * 1.55;
  const backHandLocal = {
    x: -facing * (r * 1.05 * sx) + armSwing * 0.12,
    y: shoulderLocal.y + armLen * 0.72 + armSwing * 0.28,
  };
  const swordHandLocal = {
    x: facing * (r * 1.28 * sx + 2) - armSwing * 0.1,
    y: shoulderLocal.y + armLen * 0.42 - armSwing * 0.38 - (anim === 'hit' ? 6 : 0),
  };
  const elbowBend = 9 + run * 5;
  const elbowBack = joint(shoulderLocal, backHandLocal, elbowBend, -facing);
  const elbowSword = joint(shoulderLocal, swordHandLocal, elbowBend + 2, facing);
  const backHand = xf(backHandLocal.x, backHandLocal.y);
  const swordHand = xf(swordHandLocal.x, swordHandLocal.y);
  const eBack = xf(elbowBack.x, elbowBack.y);
  const eSword = xf(elbowSword.x, elbowSword.y);

  // Sword tip — slight slash arc
  const slash = Math.sin(time * (moving ? 14 : 6) + (anim === 'hit' ? 2 : 0));
  const tipLocal = {
    x: swordHandLocal.x + facing * (22 + slash * 3.5),
    y: swordHandLocal.y - 14 + slash * 2.2 + (anim === 'hit' ? -8 : 0),
  };
  const tip = xf(tipLocal.x, tipLocal.y);
  if (opts.outSwordTip) {
    opts.outSwordTip.x = tip.x;
    opts.outSwordTip.y = tip.y;
  }

  // Soft contact shadow
  g.fillStyle(0x000000, 0.26 * (1 - death * 0.5));
  g.fillEllipse(x + hitLean * 0.2, y + r * 1.72 - death * 4, r * 1.65 * sx, r * 0.4);

  // Draw order: back limbs → torso → front limbs → sword → head
  const backIsLeft = facing > 0;
  if (backIsLeft) {
    drawThickLimb(g, [hip, kL, footL], limbW, col);
    drawThickLimb(g, [shoulder, eBack, backHand], limbW * 0.92, col);
  } else {
    drawThickLimb(g, [hip, kR, footR], limbW, col);
    drawThickLimb(g, [shoulder, eBack, backHand], limbW * 0.92, col);
  }

  // Torso
  drawThickLimb(g, [shoulder, hip], limbW + 1.4, col);

  if (backIsLeft) {
    drawThickLimb(g, [hip, kR, footR], limbW, col);
    drawThickLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  } else {
    drawThickLimb(g, [hip, kL, footL], limbW, col);
    drawThickLimb(g, [shoulder, eSword, swordHand], limbW * 0.95, col);
  }

  // Sword with thick outline + metallic blade
  g.lineStyle(7.2, 0x111111, 1);
  g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
  g.lineStyle(4.0, 0xeef2fa, 1);
  g.lineBetween(swordHand.x, swordHand.y, tip.x, tip.y);
  g.lineStyle(1.6, 0xffffff, 0.75);
  g.lineBetween(
    lerp(swordHand.x, tip.x, 0.15),
    lerp(swordHand.y, tip.y, 0.15) - 1.2,
    lerp(swordHand.x, tip.x, 0.85),
    lerp(swordHand.y, tip.y, 0.85) - 1.2
  );
  // Gold hilt crossguard
  const hx = swordHand.x - facing * 2;
  const hy = swordHand.y + 2;
  g.lineStyle(6.5, 0x111111, 1);
  g.lineBetween(hx - facing * 7, hy + 5, hx + facing * 6, hy - 6);
  g.lineStyle(3.6, 0xffb800, 1);
  g.lineBetween(hx - facing * 7, hy + 5, hx + facing * 6, hy - 6);
  g.fillStyle(0xffd200, 1);
  g.fillCircle(hx, hy, 3.2);
  g.lineStyle(1.8, 0x111111, 1);
  g.strokeCircle(hx, hy, 3.2);
  // Tip spark
  g.fillStyle(0xffffff, 0.9);
  g.fillCircle(tip.x, tip.y, 2.6);
  g.fillStyle(0xffe86a, 0.45);
  g.fillCircle(tip.x, tip.y, 5.5);

  // Head
  const hr = r * 0.82 * (1 - death * 0.08);
  g.fillStyle(0x111111, 1);
  g.fillCircle(head.x, head.y, hr + 2.4);
  g.fillStyle(col, 1);
  g.fillCircle(head.x, head.y, hr);
  g.fillStyle(0xffffff, 0.42);
  g.fillCircle(head.x - hr * 0.3 * facing, head.y - hr * 0.28, hr * 0.28);
  g.fillStyle(0xffffff, 0.16);
  g.fillCircle(head.x + hr * 0.18 * facing, head.y + hr * 0.18, hr * 0.14);

  // Local-only true identity cue (tiny inner ring — never spoils others)
  if (trueColorCue && highlight) {
    const tc = hexColor(trueColorCue);
    g.lineStyle(2.4, tc, 0.85);
    g.strokeCircle(head.x, head.y, hr * 0.42);
    g.fillStyle(tc, 0.35);
    g.fillCircle(head.x, head.y, hr * 0.18);
  }

  if (highlight && death < 0.85) {
    g.lineStyle(3.6, 0xffd200, 0.95);
    g.strokeCircle(x, y - r * 0.25, r * 2.05);
    g.lineStyle(2, 0xffe86a, 0.4);
    g.strokeCircle(x, y - r * 0.25, r * 2.28);
  }
}
