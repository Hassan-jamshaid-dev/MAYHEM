import * as THREE from 'three';
import { LAYER_GAP } from './hexGeometry';
import { HEX_LAYER_COUNT, HEX_RADIUS, HEX_SIZE } from '@mayhem/shared';

/**
 * Immersive floating sky arena — gradient sky, drifting clouds, pillars,
 * islands, banners, distant towers. Mesh count kept lean for 60fps.
 */
export function buildSkyKingdom(scene: THREE.Scene): {
  root: THREE.Group;
  update: (t: number, dt: number) => void;
  dispose: () => void;
} {
  const root = new THREE.Group();
  root.name = 'SkyKingdom';
  const lights: THREE.Light[] = [];
  const cloudSprites: THREE.Sprite[] = [];
  const bobbers: Array<{ obj: THREE.Object3D; base: THREE.Vector3; phase: number; amp: number }> =
    [];
  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const arenaR = HEX_SIZE * Math.sqrt(3) * (HEX_RADIUS + 0.8);
  const bottomY = -HEX_LAYER_COUNT * LAYER_GAP;

  scene.background = new THREE.Color(0x5ec8ff);
  // Light fog only — heavy fog washed out the hex stack in overview
  scene.fog = new THREE.FogExp2(0x8ad4ff, 0.00055);

  // 2 lights only — MeshLambert tiles + players stay cheap
  const hemi = new THREE.HemisphereLight(0xd8f0ff, 0xffc878, 1.12);
  scene.add(hemi);
  lights.push(hemi);

  const sun = new THREE.DirectionalLight(0xfff4e0, 0.92);
  sun.position.set(90, 150, 55);
  sun.castShadow = false;
  scene.add(sun);
  lights.push(sun);

  // Far gradient disc behind the arena
  const skyTex = makeSkyGradientTexture();
  textures.push(skyTex);
  const skyMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    depthWrite: false,
    fog: false,
  });
  mats.push(skyMat);
  const skyGeo = new THREE.PlaneGeometry(arenaR * 9, arenaR * 5.5);
  geos.push(skyGeo);
  const sky = new THREE.Mesh(skyGeo, skyMat);
  sky.position.set(0, -30, -arenaR * 2.6);
  sky.renderOrder = -20;
  sky.frustumCulled = false;
  root.add(sky);

  // Soft under-cloud plate
  const seaMat = new THREE.MeshBasicMaterial({
    color: 0xeaf6ff,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  mats.push(seaMat);
  const seaGeo = new THREE.CircleGeometry(arenaR * 1.55, 24);
  geos.push(seaGeo);
  const sea = new THREE.Mesh(seaGeo, seaMat);
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = bottomY - 92;
  root.add(sea);

  // Fluffy cloud sprites
  const cloudTex = makeCloudTexture();
  textures.push(cloudTex);
  const cloudMat = new THREE.SpriteMaterial({
    map: cloudTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.94,
  });
  mats.push(cloudMat);
  const cloudLayout = [
    { a: 0.2, r: 0.75, y: -18, s: 55 },
    { a: 1.1, r: 0.95, y: -35, s: 70 },
    { a: 2.0, r: 0.7, y: -10, s: 48 },
    { a: 2.9, r: 1.05, y: -42, s: 62 },
    { a: 4.0, r: 0.85, y: -22, s: 52 },
    { a: 5.1, r: 0.9, y: -55, s: 68 },
    { a: 0.7, r: 1.25, y: 20, s: 40 },
    { a: 3.4, r: 1.35, y: 8, s: 46 },
    { a: 5.6, r: 1.2, y: -70, s: 58 },
  ];
  for (let i = 0; i < cloudLayout.length; i++) {
    const c = cloudLayout[i];
    const spr = new THREE.Sprite(cloudMat);
    const rad = arenaR * c.r;
    spr.position.set(Math.cos(c.a) * rad, bottomY + c.y, Math.sin(c.a) * rad * 0.85);
    spr.scale.set(c.s * 2.2, c.s, 1);
    spr.userData.base = spr.position.clone();
    spr.userData.phase = i * 0.9;
    root.add(spr);
    cloudSprites.push(spr);
  }

  // Purple support pillars under bottom rung
  const pillarMat = new THREE.MeshLambertMaterial({ color: 0x6b3ab5 });
  const pillarCapMat = new THREE.MeshLambertMaterial({ color: 0x8e5cff });
  mats.push(pillarMat, pillarCapMat);
  const pillarGeo = new THREE.CylinderGeometry(5.5, 7.5, 58, 6);
  const capGeo = new THREE.CylinderGeometry(9, 9, 5, 6);
  geos.push(pillarGeo, capGeo);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.35;
    const r = arenaR * (0.32 + (i % 2) * 0.12);
    const p = new THREE.Mesh(pillarGeo, pillarMat);
    p.position.set(Math.cos(a) * r, bottomY + LAYER_GAP * 0.15 - 34, Math.sin(a) * r);
    p.castShadow = false;
    root.add(p);
    const cap = new THREE.Mesh(capGeo, pillarCapMat);
    cap.position.copy(p.position);
    cap.position.y += 28;
    root.add(cap);
  }

  // Floating islands with trees
  const islandMatGrass = new THREE.MeshLambertMaterial({ color: 0x3ddc78 });
  const islandMatRock = new THREE.MeshLambertMaterial({ color: 0x7a4aaa });
  const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6b4220 });
  const leafMat = new THREE.MeshLambertMaterial({ color: 0x1e9b4a });
  mats.push(islandMatGrass, islandMatRock, trunkMat, leafMat);
  const islandGeo = new THREE.CylinderGeometry(14, 10, 8, 6);
  const rockGeo = new THREE.ConeGeometry(9, 22, 5);
  const trunkGeo = new THREE.CylinderGeometry(1.2, 1.6, 10, 5);
  const leafGeo = new THREE.SphereGeometry(5.5, 6, 5);
  geos.push(islandGeo, rockGeo, trunkGeo, leafGeo);
  const islandSpot = [
    { x: -arenaR * 1.15, y: bottomY * 0.35, z: -arenaR * 0.2, s: 1.15 },
    { x: arenaR * 1.2, y: bottomY * 0.45, z: arenaR * 0.15, s: 0.95 },
    { x: arenaR * 0.35, y: bottomY * 0.7, z: arenaR * 1.05, s: 0.75 },
    { x: -arenaR * 0.85, y: bottomY * 0.55, z: arenaR * 0.9, s: 0.85 },
    { x: arenaR * 0.95, y: -12, z: -arenaR * 0.95, s: 0.7 },
  ];
  for (const spot of islandSpot) {
    const g = new THREE.Group();
    const top = new THREE.Mesh(islandGeo, islandMatGrass);
    top.position.y = 4;
    const rock = new THREE.Mesh(rockGeo, islandMatRock);
    rock.position.y = -8;
    g.add(top, rock);
    for (let ti = 0; ti < 2; ti++) {
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.set((ti - 0.5) * 8, 10, (ti % 2) * 3);
      const leaf = new THREE.Mesh(leafGeo, leafMat);
      leaf.position.set(trunk.position.x, 16, trunk.position.z);
      g.add(trunk, leaf);
    }
    g.position.set(spot.x, spot.y, spot.z);
    g.scale.setScalar(spot.s);
    root.add(g);
    bobbers.push({ obj: g, base: g.position.clone(), phase: spot.x * 0.01, amp: 2.5 });
  }

  // Distant towers + glowing crown
  const towerMat = new THREE.MeshLambertMaterial({ color: 0x5a3a9a });
  const towerHiMat = new THREE.MeshLambertMaterial({
    color: 0x3dbfff,
    emissive: 0x1a4060,
    emissiveIntensity: 0.25,
  });
  const crownMat = new THREE.MeshBasicMaterial({ color: 0xffd200 });
  mats.push(towerMat, towerHiMat, crownMat);
  const towerGeo = new THREE.BoxGeometry(16, 70, 16);
  const tipGeo = new THREE.ConeGeometry(12, 22, 5);
  const crownGeo = new THREE.ConeGeometry(8, 12, 5);
  geos.push(towerGeo, tipGeo, crownGeo);
  const towers = [
    { x: -arenaR * 1.55, z: -arenaR * 0.6, h: 1.1 },
    { x: arenaR * 1.5, z: -arenaR * 0.4, h: 0.95 },
    { x: 0, z: -arenaR * 1.65, h: 1.35 },
  ];
  for (const tw of towers) {
    const t = new THREE.Mesh(towerGeo, towerMat);
    t.position.set(tw.x, bottomY * 0.2 + 20, tw.z);
    t.scale.y = tw.h;
    root.add(t);
    const tip = new THREE.Mesh(tipGeo, towerHiMat);
    tip.position.set(tw.x, t.position.y + 38 * tw.h, tw.z);
    root.add(tip);
  }
  const crown = new THREE.Mesh(crownGeo, crownMat);
  crown.position.set(0, bottomY * 0.2 + 95, -arenaR * 1.65);
  root.add(crown);
  bobbers.push({ obj: crown, base: crown.position.clone(), phase: 1.7, amp: 4 });

  // Perimeter banners (thin boxes + gold tip)
  const bannerMat = new THREE.MeshLambertMaterial({ color: 0x6b3ab5 });
  const poleMat = new THREE.MeshLambertMaterial({ color: 0xffd200 });
  mats.push(bannerMat, poleMat);
  const bannerGeo = new THREE.BoxGeometry(10, 22, 1.5);
  const poleGeo = new THREE.CylinderGeometry(0.8, 0.8, 34, 5);
  geos.push(bannerGeo, poleGeo);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const r = arenaR * 1.02;
    const pole = new THREE.Mesh(poleGeo, poleMat);
    pole.position.set(Math.cos(a) * r, 8, Math.sin(a) * r);
    const banner = new THREE.Mesh(bannerGeo, bannerMat);
    banner.position.set(Math.cos(a) * (r - 2), 14, Math.sin(a) * (r - 2));
    banner.rotation.y = -a;
    root.add(pole, banner);
  }

  scene.add(root);

  return {
    root,
    update(t: number) {
      for (const spr of cloudSprites) {
        const base = spr.userData.base as THREE.Vector3;
        const phase = spr.userData.phase as number;
        spr.position.x = base.x + Math.sin(t * 0.1 + phase) * 10;
        spr.position.y = base.y + Math.sin(t * 0.28 + phase) * 3;
        spr.position.z = base.z + Math.cos(t * 0.08 + phase) * 6;
      }
      for (const b of bobbers) {
        b.obj.position.y = b.base.y + Math.sin(t * 0.7 + b.phase) * b.amp;
      }
    },
    dispose() {
      root.removeFromParent();
      for (const l of lights) l.removeFromParent();
      for (const g of geos) g.dispose();
      for (const m of mats) m.dispose();
      for (const t of textures) t.dispose();
      scene.fog = null;
      scene.background = null;
    },
  };
}

function makeSkyGradientTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, '#9ae0ff');
  g.addColorStop(0.35, '#5ec8ff');
  g.addColorStop(0.7, '#4aa8e8');
  g.addColorStop(1, '#3a7fd0');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function makeCloudTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 64);
  const drawBlob = (x: number, y: number, r: number, a: number) => {
    const grd = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
    grd.addColorStop(0, `rgba(255,255,255,${a})`);
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  };
  drawBlob(40, 36, 22, 0.95);
  drawBlob(62, 30, 28, 1);
  drawBlob(88, 36, 20, 0.9);
  drawBlob(54, 22, 18, 0.85);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
