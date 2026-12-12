import * as THREE from 'three';

/** Overall figure scale — must read clearly against HEX_SIZE≈38 tiles. */
const FIG_SCALE = 1.9;

function bodyMat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.38,
    metalness: 0.08,
    emissive: color,
    emissiveIntensity: 0.55,
  });
}

type DustPuff = {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  vx: number;
  vy: number;
  vz: number;
};

/**
 * High-visibility party stick figure: large scale, strong emissive,
 * black outline that draws on top, minimal dust.
 */
export class StickFigure {
  readonly group = new THREE.Group();
  readonly color: number;
  private limbs: {
    torso: THREE.Mesh;
    belly: THREE.Mesh;
    head: THREE.Mesh;
    armL: THREE.Mesh;
    armR: THREE.Mesh;
    legL: THREE.Mesh;
    legR: THREE.Mesh;
  };
  private outline: THREE.Group;
  private outlineMat: THREE.MeshBasicMaterial;
  private bob = 0;
  private squash = 1;
  private hitFlash = 0;
  private labelSprite: THREE.Sprite | null = null;
  private dust: DustPuff[] = [];
  private dustRoot = new THREE.Group();
  private dustGeo = new THREE.SphereGeometry(2.4, 5, 4);
  private dustMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
  });
  private dustAcc = 0;
  private shadow: THREE.Mesh;

  constructor(colorHex: string | number, displayName: string) {
    this.color = typeof colorHex === 'string' ? parseInt(colorHex.replace('#', ''), 16) : colorHex;

    // Slightly lower poly capsules / spheres — still readable at FIG_SCALE
    const torso = mesh(new THREE.CapsuleGeometry(5.2, 9, 4, 8), bodyMat(this.color));
    torso.position.y = 16;
    const belly = mesh(new THREE.SphereGeometry(5.6, 10, 8), bodyMat(this.color));
    belly.position.y = 13;
    const head = mesh(new THREE.SphereGeometry(6.8, 12, 10), bodyMat(this.color));
    head.position.y = 30;
    const armL = mesh(new THREE.CapsuleGeometry(2.4, 8, 3, 6), bodyMat(this.color));
    armL.position.set(-9, 18, 0);
    const armR = mesh(new THREE.CapsuleGeometry(2.4, 8, 3, 6), bodyMat(this.color));
    armR.position.set(9, 18, 0);
    const legL = mesh(new THREE.CapsuleGeometry(2.6, 9, 3, 6), bodyMat(this.color));
    legL.position.set(-4, 5.5, 0);
    const legR = mesh(new THREE.CapsuleGeometry(2.6, 9, 3, 6), bodyMat(this.color));
    legR.position.set(4, 5.5, 0);

    this.limbs = { torso, belly, head, armL, armR, legL, legR };
    for (const m of Object.values(this.limbs)) {
      m.castShadow = false;
      m.receiveShadow = false;
      m.renderOrder = 12;
      m.frustumCulled = true;
      this.group.add(m);
    }

    // Thick black outline shells — depthTest off so tiles don't bury the silhouette
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x0a0614,
      depthTest: false,
      depthWrite: false,
      transparent: true,
      opacity: 0.92,
    });
    this.outline = new THREE.Group();
    this.outline.renderOrder = 11;
    const addShell = (geo: THREE.BufferGeometry, pos: THREE.Vector3, s = 1.28) => {
      const shell = new THREE.Mesh(geo, this.outlineMat);
      shell.position.copy(pos);
      shell.scale.setScalar(s);
      shell.renderOrder = 11;
      shell.frustumCulled = true;
      this.outline.add(shell);
    };
    addShell(new THREE.CapsuleGeometry(5.2, 9, 3, 6), new THREE.Vector3(0, 16, 0));
    addShell(new THREE.SphereGeometry(5.6, 8, 6), new THREE.Vector3(0, 13, 0), 1.3);
    addShell(new THREE.SphereGeometry(6.8, 8, 6), new THREE.Vector3(0, 30, 0), 1.3);
    this.group.add(this.outline);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(11, 12),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.5;
    this.shadow.renderOrder = 1;
    this.group.add(this.shadow);

    this.group.add(this.dustRoot);
    this.group.scale.setScalar(FIG_SCALE);

    this.labelSprite = makeNameSprite(displayName, this.color);
    this.labelSprite.position.y = 42;
    this.labelSprite.renderOrder = 20;
    this.group.add(this.labelSprite);
  }

  setLocalHighlight(on: boolean) {
    if (!this.labelSprite) return;
    this.labelSprite.scale.set(on ? 52 : 42, on ? 17 : 14, 1);
  }

  setHitFlash(t: number) {
    this.hitFlash = t;
  }

  landSquash() {
    this.squash = 1.38;
  }

  update(
    dt: number,
    target: THREE.Vector3,
    facingX: number,
    facingZ: number,
    speed: number,
    alive: boolean
  ) {
    if (!alive) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;

    const k = 1 - Math.pow(0.001, dt);
    this.group.position.x += (target.x - this.group.position.x) * Math.min(1, k * 14);
    this.group.position.y += (target.y - this.group.position.y) * Math.min(1, k * 10);
    this.group.position.z += (target.z - this.group.position.z) * Math.min(1, k * 14);

    this.bob += dt * (8.5 + Math.min(12, speed * 0.09));
    this.squash += (1 - this.squash) * Math.min(1, dt * 8);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

    const run = Math.min(1, speed / 80);
    const bounce = Math.sin(this.bob) * (1.4 + run * 2.6);
    const swing = Math.sin(this.bob) * (0.4 + run * 0.65);

    this.limbs.torso.position.y = 16 + bounce * 0.35;
    this.limbs.belly.position.y = 13 + bounce * 0.3;
    this.limbs.head.position.y = 30 + bounce * 0.5;
    this.limbs.armL.rotation.x = swing;
    this.limbs.armR.rotation.x = -swing;
    this.limbs.legL.rotation.x = -swing * 1.15;
    this.limbs.legR.rotation.x = swing * 1.15;
    this.limbs.armL.rotation.z = 0.15 + run * 0.1;
    this.limbs.armR.rotation.z = -0.15 - run * 0.1;

    // Preserve FIG_SCALE while applying squash
    this.group.scale.set(FIG_SCALE, FIG_SCALE * this.squash, FIG_SCALE / Math.sqrt(this.squash));
    this.shadow.scale.set(1.1 - run * 0.15, 1, 1.1 - run * 0.15);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.26 + run * 0.1;

    if (facingX !== 0 || facingZ !== 0) {
      const ang = Math.atan2(facingX, facingZ);
      this.group.rotation.y += (ang - this.group.rotation.y) * Math.min(1, dt * 10);
    }

    const flash = this.hitFlash > 0 ? 0.55 : 0;
    for (const m of Object.values(this.limbs)) {
      const mat = m.material as THREE.MeshStandardMaterial;
      if (flash > 0) {
        mat.emissiveIntensity = 0.55 + flash;
        mat.emissive.setHex(0xffffff);
      } else {
        mat.emissiveIntensity = 0.55;
        mat.emissive.setHex(this.color);
      }
    }

    // Sparse motion dust (perf)
    this.dustAcc += dt;
    if (run > 0.35 && this.dustAcc > 0.12 && this.dust.length < 4) {
      this.dustAcc = 0;
      this.spawnDust(run);
    }
    this.updateDust(dt);
  }

  private spawnDust(run: number) {
    const mat = this.dustMat.clone();
    mat.opacity = 0.4 + run * 0.2;
    const meshP = new THREE.Mesh(this.dustGeo, mat);
    meshP.position.set((Math.random() - 0.5) * 6, 1.5, (Math.random() - 0.5) * 6);
    meshP.scale.setScalar(0.7 + Math.random() * 0.8);
    this.dustRoot.add(meshP);
    this.dust.push({
      mesh: meshP,
      life: 0.28 + Math.random() * 0.15,
      max: 0.45,
      vx: (Math.random() - 0.5) * 12,
      vy: 8 + Math.random() * 14,
      vz: (Math.random() - 0.5) * 12,
    });
  }

  private updateDust(dt: number) {
    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.life -= dt;
      d.mesh.position.x += d.vx * dt;
      d.mesh.position.y += d.vy * dt;
      d.mesh.position.z += d.vz * dt;
      d.vy -= 18 * dt;
      const t = Math.max(0, d.life / d.max);
      d.mesh.scale.setScalar(0.6 + (1 - t) * 1.4);
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.45;
      if (d.life <= 0) {
        d.mesh.removeFromParent();
        (d.mesh.material as THREE.Material).dispose();
        this.dust.splice(i, 1);
      }
    }
  }

  dispose() {
    this.group.removeFromParent();
    for (const m of Object.values(this.limbs)) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.outline.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.outlineMat.dispose();
    for (const d of this.dust) {
      d.mesh.removeFromParent();
      (d.mesh.material as THREE.Material).dispose();
    }
    this.dust = [];
    this.dustGeo.dispose();
    this.dustMat.dispose();
    this.shadow.geometry.dispose();
    (this.shadow.material as THREE.Material).dispose();
    if (this.labelSprite) {
      this.labelSprite.material.map?.dispose();
      this.labelSprite.material.dispose();
    }
  }
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material) {
  return new THREE.Mesh(geo, mat);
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
  ctx.fillStyle = `rgba(${Math.min(255, r + 20)},${Math.min(255, g + 20)},${Math.min(255, b + 20)},0.88)`;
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
  spr.scale.set(42, 14, 1);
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
