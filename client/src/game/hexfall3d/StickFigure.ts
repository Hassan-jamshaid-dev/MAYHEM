import * as THREE from 'three';

function bodyMat(color: number): THREE.MeshStandardMaterial {
  // Per-figure materials so hit-flash / emissive don't leak across players
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.32,
    metalness: 0.12,
    emissive: color,
    emissiveIntensity: 0.16,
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
 * Chunky Fall Guys–adjacent bean figure: plastic capsules, soft outline,
 * run bob, and white motion dust puffs at the feet.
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
  private bob = 0;
  private squash = 1;
  private hitFlash = 0;
  private labelSprite: THREE.Sprite | null = null;
  private dust: DustPuff[] = [];
  private dustRoot = new THREE.Group();
  private dustGeo = new THREE.SphereGeometry(2.4, 6, 5);
  private dustMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  private dustAcc = 0;
  private shadow: THREE.Mesh;

  constructor(colorHex: string | number, displayName: string) {
    this.color = typeof colorHex === 'string' ? parseInt(colorHex.replace('#', ''), 16) : colorHex;

    const torso = mesh(new THREE.CapsuleGeometry(4.8, 8, 5, 10), bodyMat(this.color));
    torso.position.y = 15;
    const belly = mesh(new THREE.SphereGeometry(5.2, 12, 10), bodyMat(this.color));
    belly.position.y = 12;
    const head = mesh(new THREE.SphereGeometry(6.2, 14, 12), bodyMat(this.color));
    head.position.y = 27.5;
    const armL = mesh(new THREE.CapsuleGeometry(2.2, 7.5, 4, 8), bodyMat(this.color));
    armL.position.set(-8.2, 17, 0);
    const armR = mesh(new THREE.CapsuleGeometry(2.2, 7.5, 4, 8), bodyMat(this.color));
    armR.position.set(8.2, 17, 0);
    const legL = mesh(new THREE.CapsuleGeometry(2.4, 8.5, 4, 8), bodyMat(this.color));
    legL.position.set(-3.6, 5, 0);
    const legR = mesh(new THREE.CapsuleGeometry(2.4, 8.5, 4, 8), bodyMat(this.color));
    legR.position.set(3.6, 5, 0);

    this.limbs = { torso, belly, head, armL, armR, legL, legR };
    for (const m of Object.values(this.limbs)) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }

    this.outline = new THREE.Group();
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const addShell = (geo: THREE.BufferGeometry, pos: THREE.Vector3, s = 1.2) => {
      const shell = new THREE.Mesh(geo, outlineMat);
      shell.position.copy(pos);
      shell.scale.setScalar(s);
      shell.renderOrder = -1;
      this.outline.add(shell);
    };
    addShell(new THREE.CapsuleGeometry(4.8, 8, 3, 6), new THREE.Vector3(0, 15, 0));
    addShell(new THREE.SphereGeometry(5.2, 8, 6), new THREE.Vector3(0, 12, 0), 1.22);
    addShell(new THREE.SphereGeometry(6.2, 8, 6), new THREE.Vector3(0, 27.5, 0), 1.22);
    this.group.add(this.outline);

    // Soft contact blob shadow
    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(9, 16),
      new THREE.MeshBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.4;
    this.group.add(this.shadow);

    this.group.add(this.dustRoot);

    this.labelSprite = makeNameSprite(displayName);
    this.labelSprite.position.y = 38;
    this.group.add(this.labelSprite);
  }

  setLocalHighlight(on: boolean) {
    if (!this.labelSprite) return;
    this.labelSprite.scale.set(on ? 44 : 36, on ? 15 : 12, 1);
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

    this.limbs.torso.position.y = 15 + bounce * 0.35;
    this.limbs.belly.position.y = 12 + bounce * 0.3;
    this.limbs.head.position.y = 27.5 + bounce * 0.5;
    this.limbs.armL.rotation.x = swing;
    this.limbs.armR.rotation.x = -swing;
    this.limbs.legL.rotation.x = -swing * 1.15;
    this.limbs.legR.rotation.x = swing * 1.15;
    this.limbs.armL.rotation.z = 0.15 + run * 0.1;
    this.limbs.armR.rotation.z = -0.15 - run * 0.1;

    this.group.scale.set(1, this.squash, 1 / Math.sqrt(this.squash));
    this.shadow.scale.set(1.1 - run * 0.15, 1, 1.1 - run * 0.15);
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = 0.22 + run * 0.1;

    if (facingX !== 0 || facingZ !== 0) {
      const ang = Math.atan2(facingX, facingZ);
      this.group.rotation.y += (ang - this.group.rotation.y) * Math.min(1, dt * 10);
    }

    const flash = this.hitFlash > 0 ? 0.55 : 0;
    for (const m of Object.values(this.limbs)) {
      const mat = m.material as THREE.MeshStandardMaterial;
      // Shared mats — only bump emissive intensity briefly via a per-instance approach
      // is limited; flash is still readable as scale punch on hit.
      if (flash > 0) {
        mat.emissiveIntensity = 0.16 + flash;
        mat.emissive.setHex(0xffffff);
      } else {
        mat.emissiveIntensity = 0.16;
        mat.emissive.setHex(this.color);
      }
    }

    // Motion dust
    this.dustAcc += dt;
    if (run > 0.25 && this.dustAcc > 0.06) {
      this.dustAcc = 0;
      this.spawnDust(run);
    }
    this.updateDust(dt);
  }

  private spawnDust(run: number) {
    const mat = this.dustMat.clone();
    mat.opacity = 0.5 + run * 0.25;
    const meshP = new THREE.Mesh(this.dustGeo, mat);
    meshP.position.set((Math.random() - 0.5) * 6, 1.5, (Math.random() - 0.5) * 6);
    meshP.scale.setScalar(0.7 + Math.random() * 0.8);
    this.dustRoot.add(meshP);
    this.dust.push({
      mesh: meshP,
      life: 0.35 + Math.random() * 0.2,
      max: 0.55,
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
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = t * 0.55;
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
        (o.material as THREE.Material).dispose();
      }
    });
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

function makeNameSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  // Pill backdrop
  ctx.fillStyle = 'rgba(42,11,92,0.75)';
  roundRect(ctx, 24, 12, 208, 40, 16);
  ctx.fill();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 4;
  roundRect(ctx, 24, 12, 208, 40, 16);
  ctx.stroke();
  ctx.font = 'bold 26px "Fredoka", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#111';
  ctx.strokeText(name.slice(0, 12), 128, 32);
  ctx.fillStyle = '#fff';
  ctx.fillText(name.slice(0, 12), 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const spr = new THREE.Sprite(mat);
  spr.scale.set(36, 12, 1);
  spr.center.set(0.5, 0);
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
