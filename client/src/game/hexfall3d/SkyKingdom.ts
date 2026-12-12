import * as THREE from 'three';
import { LAYER_GAP } from './hexGeometry';
import { HEX_LAYER_COUNT } from '@mayhem/shared';

/**
 * Dense sky-kingdom backdrop matching Hex Fall mockups:
 * fluffy clouds, floating islands with trees, banners, crown arch,
 * blimp, rails-adjacent props, plastic-toy lighting.
 */
export function buildSkyKingdom(scene: THREE.Scene): {
  root: THREE.Group;
  clouds: THREE.Mesh[];
  update: (t: number, dt: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = 'SkyKingdom';
  const disposables: THREE.Object3D[] = [];
  const clouds: THREE.Mesh[] = [];

  scene.fog = new THREE.FogExp2(0x7ec8ff, 0.00095);
  scene.background = new THREE.Color(0x5ec8ff);

  const hemi = new THREE.HemisphereLight(0xc8ecff, 0xffd090, 1.05);
  scene.add(hemi);
  disposables.push(hemi);

  const sun = new THREE.DirectionalLight(0xfff6e8, 1.55);
  sun.position.set(140, 240, 90);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 1000;
  sun.shadow.camera.left = -420;
  sun.shadow.camera.right = 420;
  sun.shadow.camera.top = 420;
  sun.shadow.camera.bottom = -420;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  disposables.push(sun);

  const rim = new THREE.DirectionalLight(0xa8d8ff, 0.7);
  rim.position.set(-110, 70, -160);
  scene.add(rim);
  disposables.push(rim);

  const fill = new THREE.PointLight(0xffd200, 0.55, 560);
  fill.position.set(0, 50, 0);
  scene.add(fill);
  disposables.push(fill);

  const warm = new THREE.PointLight(0xff8c42, 0.35, 400);
  warm.position.set(80, 30, -60);
  scene.add(warm);
  disposables.push(warm);

  // Fluffy cloud puffs
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });
  for (let i = 0; i < 40; i++) {
    const puff = new THREE.Group();
    const n = 3 + (i % 4);
    for (let j = 0; j < n; j++) {
      const s = 16 + ((i * 7 + j * 11) % 26);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(s, 8, 6), cloudMat);
      ball.position.set((j - 1.2) * s * 0.65, (j % 2) * 7, (j - 1) * 5);
      puff.add(ball);
    }
    const ang = (i / 40) * Math.PI * 2;
    const rad = 160 + (i % 6) * 45;
    const yBand = i < 22 ? -HEX_LAYER_COUNT * LAYER_GAP - 30 - (i % 5) * 22 : 40 + (i % 4) * 28;
    puff.position.set(Math.cos(ang) * rad, yBand, Math.sin(ang) * rad * 0.88);
    puff.scale.setScalar(0.65 + (i % 5) * 0.14);
    root.add(puff);
    const drive = puff.children[0] as THREE.Mesh;
    clouds.push(drive);
    drive.userData.base = puff.position.clone();
    drive.userData.puff = puff;
    drive.userData.phase = i * 0.65;
  }

  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4ccf5a, roughness: 0.5, metalness: 0.06 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b7a68, roughness: 0.68, metalness: 0.1 });
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.8, metalness: 0.05 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e9b4a, roughness: 0.55, metalness: 0.05 });
  const purpleMat = new THREE.MeshStandardMaterial({
    color: 0x6b3ab5,
    roughness: 0.42,
    metalness: 0.18,
    emissive: 0x3a1a70,
    emissiveIntensity: 0.28,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xffd200,
    roughness: 0.32,
    metalness: 0.45,
    emissive: 0xffa800,
    emissiveIntensity: 0.5,
  });

  // Floating islands with trees + banners
  for (let i = 0; i < 10; i++) {
    const island = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(26 + i * 3.5, 20, 11, 7), grassMat);
    const base = new THREE.Mesh(new THREE.ConeGeometry(18 + i * 2.8, 48 + i * 7, 7), rockMat);
    base.position.y = -28;
    base.rotation.y = Math.PI / 6;
    island.add(top, base);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3.5, 5, 70 + i * 10, 6), rockMat);
    pillar.position.y = -65;
    island.add(pillar);

    for (let t = 0; t < 2 + (i % 3); t++) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 11, 5), trunkMat);
      trunk.position.y = 8;
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(6.5 + t, 13, 6), leafMat);
      canopy.position.y = 18;
      const canopy2 = new THREE.Mesh(new THREE.ConeGeometry(5 + t * 0.5, 10, 6), leafMat);
      canopy2.position.y = 24;
      tree.add(trunk, canopy, canopy2);
      const ang = t * 1.7 + i;
      tree.position.set(Math.cos(ang) * (9 + t * 4), 2, Math.sin(ang) * (9 + t * 4));
      island.add(tree);
    }

    // Banner post
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 22, 6), rockMat);
    pole.position.set(-10, 14, 8);
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(10, 16), purpleMat);
    banner.position.set(-10, 12, 9);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(2.5, 5, 5), goldMat);
    crown.position.set(-10, 14, 9.2);
    island.add(pole, banner, crown);

    const a = (i / 10) * Math.PI * 2 + 0.35;
    island.position.set(
      Math.cos(a) * (240 + i * 16),
      20 + (i % 4) * 24,
      Math.sin(a) * (220 + i * 12)
    );
    island.rotation.y = a;
    root.add(island);
  }

  // Party blimp
  const blimp = buildBlimp(purpleMat, goldMat);
  blimp.position.set(160, 90, -140);
  blimp.name = 'partyBlimp';
  root.add(blimp);

  // Crown gatehouse
  const gate = buildGatehouse(rockMat, purpleMat, goldMat);
  gate.position.set(0, 18, -220);
  root.add(gate);

  // Support pillars under layers
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x9a8b78,
    roughness: 0.62,
    metalness: 0.06,
  });
  for (let layer = 0; layer < HEX_LAYER_COUNT; layer++) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + layer * 0.18;
      const r = 100 + layer * 8;
      const h = 42 + layer * LAYER_GAP * 0.4;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3.4, h, 6), pillarMat);
      p.position.set(Math.cos(a) * r, -layer * LAYER_GAP - h * 0.5 - 6, Math.sin(a) * r);
      p.castShadow = true;
      root.add(p);
    }
  }

  // Perimeter banners around top ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const r = 125;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 28, 6), purpleMat);
    post.position.set(Math.cos(a) * r, 12, Math.sin(a) * r);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(12, 20), purpleMat.clone());
    flag.position.set(Math.cos(a) * (r + 6), 10, Math.sin(a) * (r + 6));
    flag.lookAt(0, 10, 0);
    const gem = new THREE.Mesh(new THREE.ConeGeometry(3, 6, 5), goldMat);
    gem.position.copy(flag.position);
    gem.position.y += 4;
    root.add(post, flag, gem);
  }

  // Soft cloud sea
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(1000, 56),
    new THREE.MeshStandardMaterial({
      color: 0xe8f6ff,
      roughness: 1,
      transparent: true,
      opacity: 0.88,
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -HEX_LAYER_COUNT * LAYER_GAP - 130;
  root.add(sea);

  scene.add(root);

  return {
    root,
    clouds,
    update(t: number) {
      for (const c of clouds) {
        const puff = c.userData.puff as THREE.Group;
        const base = c.userData.base as THREE.Vector3;
        const phase = c.userData.phase as number;
        puff.position.x = base.x + Math.sin(t * 0.15 + phase) * 14;
        puff.position.z = base.z + Math.cos(t * 0.12 + phase) * 12;
        puff.position.y = base.y + Math.sin(t * 0.4 + phase) * 5;
      }
      const bl = root.getObjectByName('partyBlimp');
      if (bl) {
        bl.position.x = 160 + Math.sin(t * 0.2) * 30;
        bl.position.y = 90 + Math.sin(t * 0.55) * 8;
        bl.rotation.z = Math.sin(t * 0.3) * 0.06;
      }
    },
    dispose() {
      root.removeFromParent();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
      for (const d of disposables) d.removeFromParent();
      scene.fog = null;
    },
  };
}

function buildBlimp(
  purple: THREE.MeshStandardMaterial,
  gold: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(22, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0xff7a3a,
      roughness: 0.4,
      metalness: 0.15,
      emissive: 0xff5520,
      emissiveIntensity: 0.15,
    })
  );
  hull.scale.set(1.6, 0.85, 0.85);
  const stripe = new THREE.Mesh(new THREE.SphereGeometry(22.2, 16, 12), purple);
  stripe.scale.set(1.62, 0.45, 0.86);
  const gondola = new THREE.Mesh(new THREE.BoxGeometry(16, 8, 10), purple);
  gondola.position.y = -18;
  const fin = new THREE.Mesh(new THREE.BoxGeometry(6, 10, 2), gold);
  fin.position.set(-28, 2, 0);
  g.add(hull, stripe, gondola, fin);
  return g;
}

function buildGatehouse(
  stone: THREE.MeshStandardMaterial,
  purple: THREE.MeshStandardMaterial,
  gold: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();

  const left = new THREE.Mesh(new THREE.BoxGeometry(30, 78, 24), stone);
  left.position.set(-42, 22, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(30, 78, 24), stone);
  right.position.set(42, 22, 0);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(60, 20, 26), purple);
  arch.position.set(0, 58, 0);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(14, 14, 28), gold);
  keystone.position.set(0, 58, 2);
  g.add(left, right, arch, keystone);

  for (const x of [-42, 42]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(16, 32), purple);
    banner.position.set(x, 20, 14);
    g.add(banner);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(4.5, 8, 5), gold);
    crown.position.set(x, 26, 14.3);
    g.add(crown);
  }

  const bigCrown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(12, 2.6, 8, 22), gold);
  band.rotation.x = Math.PI / 2;
  bigCrown.add(band);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(2.6, 10, 4), gold);
    const a = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 12, 7, Math.sin(a) * 12);
    bigCrown.add(spike);
  }
  bigCrown.position.set(0, 82, 0);
  bigCrown.name = 'victoryCrown';
  g.add(bigCrown);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d')!;
  const grd = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grd.addColorStop(0, 'rgba(255,210,0,0.95)');
  grd.addColorStop(1, 'rgba(255,210,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  glow.scale.set(80, 80, 1);
  glow.position.set(0, 82, -2);
  g.add(glow);

  const flagMatW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.05 });
  const flagMatB = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.55, metalness: 0.05 });
  for (const side of [-1, 1] as const) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 40, 6), stone);
    pole.position.set(side * 66, 32, 8);
    g.add(pole);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) {
        const cell = new THREE.Mesh(
          new THREE.PlaneGeometry(4.4, 4.4),
          (row + col) % 2 === 0 ? flagMatW : flagMatB
        );
        cell.position.set(side * (72 + col * 4.4), 44 - row * 4.4, 8.3);
        g.add(cell);
      }
    }
  }

  return g;
}
