import * as THREE from 'three';

/** Overall figure scale — must read clearly against HEX_SIZE≈38 tiles. */
const FIG_SCALE = 2.35;

export type StickPose = 'idle' | 'run' | 'jump' | 'fall' | 'land' | 'elim';

/**
 * Chunky readable party figure: flat Basic colors + BackSide outline shells.
 * Smooth position lerp happens here; scene only feeds targets.
 */
export class StickFigure {
  readonly group = new THREE.Group();
  readonly color: number;
  private mat: THREE.MeshBasicMaterial;
  private outlineMat: THREE.MeshBasicMaterial;
  private limbs: {
    torso: THREE.Mesh;
    head: THREE.Mesh;
    armL: THREE.Mesh;
    armR: THREE.Mesh;
    legL: THREE.Mesh;
    legR: THREE.Mesh;
  };
  private outlineParts: THREE.Mesh[] = [];
  private bob = 0;
  private squash = 1;
  private pose: StickPose = 'idle';
  private poseT = 0;
  private labelSprite: THREE.Sprite | null = null;
  private shadow: THREE.Mesh;
  private renderPos = new THREE.Vector3();
  private primed = false;

  constructor(colorHex: string | number, displayName: string) {
    this.color =
      typeof colorHex === 'string' ? parseInt(colorHex.replace('#', ''), 16) : colorHex;

    // Flat saturated fill — always readable, zero lighting cost
    this.mat = new THREE.MeshBasicMaterial({ color: this.color });
    // Classic inverted-hull outline (BackSide of slightly larger mesh)
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x0a0614,
      side: THREE.BackSide,
    });

    const torso = part(new THREE.CapsuleGeometry(5.6, 10, 3, 6), this.mat, this.outlineMat, 1.18);
    torso.mesh.position.y = 16;
    torso.outline.position.y = 16;

    const head = part(new THREE.SphereGeometry(7.4, 8, 6), this.mat, this.outlineMat, 1.2);
    head.mesh.position.y = 30;
    head.outline.position.y = 30;

    const armL = part(new THREE.CapsuleGeometry(2.6, 8, 2, 5), this.mat, this.outlineMat, 1.25);
    armL.mesh.position.set(-9.8, 18, 0);
    armL.outline.position.copy(armL.mesh.position);

    const armR = part(new THREE.CapsuleGeometry(2.6, 8, 2, 5), this.mat, this.outlineMat, 1.25);
    armR.mesh.position.set(9.8, 18, 0);
    armR.outline.position.copy(armR.mesh.position);

    const legL = part(new THREE.CapsuleGeometry(2.8, 9, 2, 5), this.mat, this.outlineMat, 1.25);
    legL.mesh.position.set(-4.3, 5.5, 0);
    legL.outline.position.copy(legL.mesh.position);

    const legR = part(new THREE.CapsuleGeometry(2.8, 9, 2, 5), this.mat, this.outlineMat, 1.25);
    legR.mesh.position.set(4.3, 5.5, 0);
    legR.outline.position.copy(legR.mesh.position);

    this.limbs = {
      torso: torso.mesh,
      head: head.mesh,
      armL: armL.mesh,
      armR: armR.mesh,
      legL: legL.mesh,
      legR: legR.mesh,
    };
    this.outlineParts = [
      torso.outline,
      head.outline,
      armL.outline,
      armR.outline,
      legL.outline,
      legR.outline,
    ];

    for (const m of Object.values(this.limbs)) this.group.add(m);
    for (const o of this.outlineParts) this.group.add(o);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(12, 10),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.4;
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow);

    this.group.scale.setScalar(FIG_SCALE);

    this.labelSprite = makeNameSprite(displayName, this.color);
    this.labelSprite.position.y = 46;
    this.labelSprite.renderOrder = 20;
    this.group.add(this.labelSprite);
  }

  setLocalHighlight(on: boolean) {
    if (!this.labelSprite) return;
    this.labelSprite.scale.set(on ? 54 : 44, on ? 18 : 14.5, 1);
  }

  landSquash() {
    this.squash = 1.42;
    this.setPose('land');
  }

  setPose(pose: StickPose) {
    if (this.pose === pose && pose !== 'land' && pose !== 'jump') return;
    this.pose = pose;
    this.poseT = 0;
    if (pose === 'jump') this.squash = 0.78;
    if (pose === 'land') this.squash = Math.max(this.squash, 1.38);
    if (pose === 'elim') this.squash = 1.55;
  }

  snapTo(target: THREE.Vector3) {
    this.renderPos.copy(target);
    this.group.position.copy(target);
    this.primed = true;
  }

  update(
    dt: number,
    target: THREE.Vector3,
    facingX: number,
    facingZ: number,
    speed: number,
    alive: boolean
  ) {
    this.poseT += dt;

    if (!alive || this.pose === 'elim') {
      // Brief tumble then hide
      this.group.visible = this.poseT < 0.55;
      if (this.group.visible) {
        this.group.rotation.z = this.poseT * 4.5;
        this.group.position.y = this.renderPos.y - this.poseT * this.poseT * 120;
        this.group.scale.set(
          FIG_SCALE * (1 + this.poseT),
          FIG_SCALE * Math.max(0.2, 1 - this.poseT * 1.4),
          FIG_SCALE * (1 + this.poseT * 0.3)
        );
      }
      return;
    }
    this.group.visible = true;
    this.group.rotation.z *= Math.max(0, 1 - dt * 8);

    if (!this.primed) {
      this.snapTo(target);
    } else {
      const k = 1 - Math.exp(-14 * dt);
      this.renderPos.x += (target.x - this.renderPos.x) * k;
      this.renderPos.y += (target.y - this.renderPos.y) * Math.min(1, k * 0.85);
      this.renderPos.z += (target.z - this.renderPos.z) * k;
      this.group.position.copy(this.renderPos);
    }

    // Auto pose from motion when not in a short one-shot
    if (this.pose === 'land' && this.poseT > 0.22) this.pose = speed > 25 ? 'run' : 'idle';
    if (this.pose === 'jump' && this.poseT > 0.28) this.pose = 'fall';
    if (this.pose !== 'jump' && this.pose !== 'fall' && this.pose !== 'land') {
      this.pose = speed > 22 ? 'run' : 'idle';
    }

    const runMul = this.pose === 'run' ? 1 : this.pose === 'jump' || this.pose === 'fall' ? 0.35 : 0.2;
    this.bob += dt * (8.5 + Math.min(12, speed * 0.09)) * (0.4 + runMul);
    this.squash += (1 - this.squash) * Math.min(1, dt * 9);

    const run = Math.min(1, speed / 80) * runMul;
    let bounce = Math.sin(this.bob) * (1.5 + run * 2.8);
    let swing = Math.sin(this.bob) * (0.42 + run * 0.7);
    let armZ = 0.16 + run * 0.1;
    let stretchY = this.squash;

    if (this.pose === 'jump') {
      bounce = 4;
      swing = -0.55;
      armZ = 0.55;
      stretchY = 0.82;
    } else if (this.pose === 'fall') {
      bounce = -2 + Math.sin(this.poseT * 18) * 1.2;
      swing = 0.85;
      armZ = 0.75;
      stretchY = 1.12;
    } else if (this.pose === 'land') {
      bounce = -3;
      swing = 0.15;
      stretchY = 1.35;
    }

    this.limbs.torso.position.y = 16 + bounce * 0.35;
    this.limbs.head.position.y = 30 + bounce * 0.5;
    this.limbs.armL.rotation.x = swing;
    this.limbs.armR.rotation.x = -swing;
    this.limbs.legL.rotation.x = -swing * 1.15;
    this.limbs.legR.rotation.x = swing * 1.15;
    this.limbs.armL.rotation.z = armZ;
    this.limbs.armR.rotation.z = -armZ;

    // Sync outline hulls to limb transforms (scale already baked into outline)
    const pairs: Array<[THREE.Mesh, THREE.Mesh]> = [
      [this.limbs.torso, this.outlineParts[0]],
      [this.limbs.head, this.outlineParts[1]],
      [this.limbs.armL, this.outlineParts[2]],
      [this.limbs.armR, this.outlineParts[3]],
      [this.limbs.legL, this.outlineParts[4]],
      [this.limbs.legR, this.outlineParts[5]],
    ];
    for (const [limb, outline] of pairs) {
      outline.position.copy(limb.position);
      outline.rotation.copy(limb.rotation);
    }

    this.group.scale.set(FIG_SCALE, FIG_SCALE * stretchY, FIG_SCALE / Math.sqrt(Math.max(0.5, stretchY)));
    this.shadow.scale.set(1.1 - run * 0.15, 1, 1.1 - run * 0.15);
    this.shadow.visible = this.pose !== 'fall' && this.pose !== 'jump';

    if (facingX !== 0 || facingZ !== 0) {
      const ang = Math.atan2(facingX, facingZ);
      let d = ang - this.group.rotation.y;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.group.rotation.y += d * Math.min(1, dt * 11);
    }
  }

  dispose() {
    this.group.removeFromParent();
    // mesh + outline share geometry — dispose once per unique buffer
    const seen = new Set<THREE.BufferGeometry>();
    for (const m of Object.values(this.limbs)) {
      if (!seen.has(m.geometry)) {
        seen.add(m.geometry);
        m.geometry.dispose();
      }
    }
    this.mat.dispose();
    this.outlineMat.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as THREE.Material).dispose();
    if (this.labelSprite) {
      this.labelSprite.material.map?.dispose();
      this.labelSprite.material.dispose();
    }
  }
}

function part(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  outlineMat: THREE.Material,
  outlineScale: number
) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.renderOrder = 13;
  // Shared geo is fine — BackSide hull reads the same buffers
  const outline = new THREE.Mesh(geo, outlineMat);
  outline.scale.setScalar(outlineScale);
  outline.castShadow = false;
  outline.renderOrder = 12;
  return { mesh, outline };
}

function makeNameSprite(name: string, color: number): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  ctx.fillStyle = `rgba(${Math.min(255, r + 20)},${Math.min(255, g + 20)},${Math.min(255, b + 20)},0.92)`;
  roundRect(ctx, 20, 10, 216, 44, 18);
  ctx.fill();
  ctx.strokeStyle = '#0a0614';
  ctx.lineWidth = 5;
  roundRect(ctx, 20, 10, 216, 44, 18);
  ctx.stroke();
  ctx.font = 'bold 28px "Fredoka", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0a0614';
  ctx.strokeText(name.slice(0, 12), 128, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(name.slice(0, 12), 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(44, 14.5, 1);
  spr.center.set(0.5, 0);
  spr.renderOrder = 20;
  return spr;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
