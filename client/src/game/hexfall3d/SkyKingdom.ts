import * as THREE from 'three';
import { LAYER_GAP } from './hexGeometry';
import { HEX_LAYER_COUNT } from '@mayhem/shared';

/**
 * Bright sky-kingdom backdrop: gradient sky, fluffy clouds,
 * floating islands, stone pillars under platforms, crown gate.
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

  // Soft fog for depth in the clouds below
  scene.fog = new THREE.FogExp2(0x7ec8ff, 0.00115);
  scene.background = new THREE.Color(0x5ec8ff);

  // Hemisphere + key + rim = plastic toy look
  const hemi = new THREE.HemisphereLight(0xb8e4ff, 0xffc878, 0.95);
  scene.add(hemi);
  disposables.push(hemi);

  const sun = new THREE.DirectionalLight(0xfff4e0, 1.35);
  sun.position.set(120, 220, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.near = 20;
  sun.shadow.camera.far = 600;
  sun.shadow.camera.left = -220;
  sun.shadow.camera.right = 220;
  sun.shadow.camera.top = 220;
  sun.shadow.camera.bottom = -220;
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  disposables.push(sun);

  const rim = new THREE.DirectionalLight(0xa8d4ff, 0.55);
  rim.position.set(-90, 60, -140);
  scene.add(rim);
  disposables.push(rim);

  const fill = new THREE.PointLight(0xffd200, 0.45, 500);
  fill.position.set(0, 40, 0);
  scene.add(fill);
  disposables.push(fill);

  // Cloud puffs under / around arena
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 1,
    metalness: 0,
    flatShading: true,
  });
  for (let i = 0; i < 28; i++) {
    const puff = new THREE.Group();
    const n = 3 + (i % 3);
    for (let j = 0; j < n; j++) {
      const s = 18 + (i * 7 + j * 11) % 22;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(s, 7, 6), cloudMat);
      ball.position.set((j - 1) * s * 0.7, (j % 2) * 6, (j - 1) * 4);
      puff.add(ball);
    }
    const ang = (i / 28) * Math.PI * 2;
    const rad = 180 + (i % 5) * 40;
    puff.position.set(
      Math.cos(ang) * rad,
      -HEX_LAYER_COUNT * LAYER_GAP - 40 - (i % 4) * 25,
      Math.sin(ang) * rad * 0.85
    );
    puff.scale.setScalar(0.7 + (i % 4) * 0.15);
    root.add(puff);
    // drive one mesh for drift
    const drive = puff.children[0] as THREE.Mesh;
    clouds.push(drive);
    drive.userData.base = puff.position.clone();
    drive.userData.puff = puff;
    drive.userData.phase = i * 0.7;
  }

  // Floating islands (background)
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x4ccf5a, roughness: 0.55, metalness: 0.05 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b7a68, roughness: 0.7, metalness: 0.1 });
  for (let i = 0; i < 6; i++) {
    const island = new THREE.Group();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(28 + i * 4, 22, 10, 6), grassMat);
    top.position.y = 0;
    const base = new THREE.Mesh(new THREE.ConeGeometry(20 + i * 3, 50 + i * 8, 6), rockMat);
    base.position.y = -28;
    base.rotation.y = Math.PI / 6;
    island.add(top, base);
    // Pillar under
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(4, 5.5, 80 + i * 12, 6),
      rockMat
    );
    pillar.position.y = -70;
    island.add(pillar);
    const a = (i / 6) * Math.PI * 2 + 0.4;
    island.position.set(Math.cos(a) * (260 + i * 20), 30 + (i % 3) * 25, Math.sin(a) * (240 + i * 15));
    island.rotation.y = a;
    root.add(island);
  }

  // Crown gatehouse behind arena
  const gate = buildGatehouse();
  gate.position.set(0, 18, -210);
  root.add(gate);

  // Support pillars under each layer ring (visual only)
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x9a8b78,
    roughness: 0.65,
    metalness: 0.05,
  });
  for (let layer = 0; layer < HEX_LAYER_COUNT; layer++) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + layer * 0.2;
      const r = 95 + layer * 8;
      const h = 40 + layer * LAYER_GAP * 0.4;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.2, h, 6), pillarMat);
      p.position.set(Math.cos(a) * r, -layer * LAYER_GAP - h * 0.5 - 6, Math.sin(a) * r);
      p.castShadow = true;
      root.add(p);
    }
  }

  // Soft cloud sea plane far below
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(900, 48),
    new THREE.MeshStandardMaterial({
      color: 0xe8f6ff,
      roughness: 1,
      transparent: true,
      opacity: 0.85,
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -HEX_LAYER_COUNT * LAYER_GAP - 120;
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
        puff.position.x = base.x + Math.sin(t * 0.15 + phase) * 12;
        puff.position.z = base.z + Math.cos(t * 0.12 + phase) * 10;
        puff.position.y = base.y + Math.sin(t * 0.4 + phase) * 4;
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

function buildGatehouse(): THREE.Group {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: 0xa89880, roughness: 0.7, metalness: 0.08 });
  const purple = new THREE.MeshStandardMaterial({
    color: 0x6b3ab5,
    roughness: 0.45,
    metalness: 0.15,
    emissive: 0x3a1a70,
    emissiveIntensity: 0.25,
  });
  const gold = new THREE.MeshStandardMaterial({
    color: 0xffd200,
    roughness: 0.35,
    metalness: 0.4,
    emissive: 0xffa800,
    emissiveIntensity: 0.55,
  });

  const left = new THREE.Mesh(new THREE.BoxGeometry(28, 70, 22), stone);
  left.position.set(-40, 20, 0);
  const right = new THREE.Mesh(new THREE.BoxGeometry(28, 70, 22), stone);
  right.position.set(40, 20, 0);
  const arch = new THREE.Mesh(new THREE.BoxGeometry(56, 18, 24), stone);
  arch.position.set(0, 52, 0);
  g.add(left, right, arch);

  // Banners
  for (const x of [-40, 40]) {
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(14, 28), purple);
    banner.position.set(x, 18, 12);
    g.add(banner);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(4, 7, 5), gold);
    crown.position.set(x, 22, 12.2);
    g.add(crown);
  }

  // Floating victory crown
  const bigCrown = new THREE.Group();
  const band = new THREE.Mesh(new THREE.TorusGeometry(10, 2.2, 8, 20), gold);
  band.rotation.x = Math.PI / 2;
  bigCrown.add(band);
  for (let i = 0; i < 5; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(2.2, 8, 4), gold);
    const a = (i / 5) * Math.PI * 2;
    spike.position.set(Math.cos(a) * 10, 6, Math.sin(a) * 10);
    bigCrown.add(spike);
  }
  bigCrown.position.set(0, 78, 0);
  bigCrown.name = 'victoryCrown';
  g.add(bigCrown);

  // Soft glow sprite behind crown
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d')!;
  const grd = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grd.addColorStop(0, 'rgba(255,210,0,0.9)');
  grd.addColorStop(1, 'rgba(255,210,0,0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
  );
  glow.scale.set(70, 70, 1);
  glow.position.set(0, 78, -2);
  g.add(glow);

  return g;
}
