import * as THREE from 'three';

const MAT_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function bodyMat(color: number): THREE.MeshStandardMaterial {
  const key = color.toString(16);
  let m = MAT_CACHE.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.38,
      metalness: 0.08,
      emissive: color,
      emissiveIntensity: 0.12,
    });
    MAT_CACHE.set(key, m);
  }
  return m;
}

/**
 * Chunky Fall Guys–adjacent stick figure: capsules + sphere head,
 * soft outline via slightly larger dark limbs underneath.
 */
export class StickFigure {
  readonly group = new THREE.Group();
  readonly color: number;
  private limbs: {
    torso: THREE.Mesh;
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

  constructor(colorHex: string | number, displayName: string) {
    this.color = typeof colorHex === 'string' ? parseInt(colorHex.replace('#', ''), 16) : colorHex;
    const mat = bodyMat(this.color);

    const torso = mesh(new THREE.CapsuleGeometry(4.2, 9, 4, 8), mat);
    torso.position.y = 14;
    const head = mesh(new THREE.SphereGeometry(5.4, 12, 10), mat);
    head.position.y = 26;
    const armL = mesh(new THREE.CapsuleGeometry(1.9, 7, 4, 6), mat);
    armL.position.set(-7.2, 16, 0);
    const armR = mesh(new THREE.CapsuleGeometry(1.9, 7, 4, 6), mat);
    armR.position.set(7.2, 16, 0);
    const legL = mesh(new THREE.CapsuleGeometry(2.1, 8, 4, 6), mat);
    legL.position.set(-3.2, 5, 0);
    const legR = mesh(new THREE.CapsuleGeometry(2.1, 8, 4, 6), mat);
    legR.position.set(3.2, 5, 0);

    this.limbs = { torso, head, armL, armR, legL, legR };
    for (const m of Object.values(this.limbs)) {
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    }

    // Soft dark outline shells (slightly larger, behind)
    this.outline = new THREE.Group();
    const outlineMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
    const addShell = (geo: THREE.BufferGeometry, pos: THREE.Vector3, s = 1.18) => {
      const shell = new THREE.Mesh(geo, outlineMat);
      shell.position.copy(pos);
      shell.scale.setScalar(s);
      shell.renderOrder = -1;
      this.outline.add(shell);
    };
    addShell(new THREE.CapsuleGeometry(4.2, 9, 3, 6), new THREE.Vector3(0, 14, 0));
    addShell(new THREE.SphereGeometry(5.4, 8, 6), new THREE.Vector3(0, 26, 0), 1.2);
    this.group.add(this.outline);

    this.labelSprite = makeNameSprite(displayName);
    this.labelSprite.position.y = 36;
    this.group.add(this.labelSprite);
  }

  setLocalHighlight(on: boolean) {
    if (!this.labelSprite) return;
    this.labelSprite.scale.set(on ? 42 : 36, on ? 14 : 12, 1);
  }

  setHitFlash(t: number) {
    this.hitFlash = t;
  }

  landSquash() {
    this.squash = 1.32;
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

    this.bob += dt * (8 + Math.min(10, speed * 0.08));
    this.squash += (1 - this.squash) * Math.min(1, dt * 8);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

    const run = Math.min(1, speed / 80);
    const bounce = Math.sin(this.bob) * (1.2 + run * 2.2);
    const swing = Math.sin(this.bob) * (0.35 + run * 0.55);

    this.limbs.torso.position.y = 14 + bounce * 0.35;
    this.limbs.head.position.y = 26 + bounce * 0.45;
    this.limbs.armL.rotation.x = swing;
    this.limbs.armR.rotation.x = -swing;
    this.limbs.legL.rotation.x = -swing * 1.1;
    this.limbs.legR.rotation.x = swing * 1.1;

    this.group.scale.set(1, this.squash, 1 / Math.sqrt(this.squash));

    if (facingX !== 0 || facingZ !== 0) {
      const ang = Math.atan2(facingX, facingZ);
      this.group.rotation.y += (ang - this.group.rotation.y) * Math.min(1, dt * 10);
    }

    // Hit flash → white emissive bump
    const flash = this.hitFlash > 0 ? 0.55 : 0;
    for (const m of Object.values(this.limbs)) {
      const mat = m.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = 0.12 + flash;
      if (flash > 0) mat.emissive.setHex(0xffffff);
      else mat.emissive.setHex(this.color);
    }
  }

  dispose() {
    this.group.removeFromParent();
    // Shared body mats stay cached; outline geos are unique per figure
    this.outline.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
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
  ctx.font = 'bold 28px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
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
