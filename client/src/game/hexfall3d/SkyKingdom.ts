import * as THREE from 'three';
import { LAYER_GAP } from './hexGeometry';
import { HEX_LAYER_COUNT, HEX_RADIUS, HEX_SIZE } from '@mayhem/shared';

/**
 * Tight arena backdrop for Hex Fall — sky + near haze only.
 * Distant islands / blimp / gatehouse stripped for perf + focus on the hex stack.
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

  const arenaR = HEX_SIZE * Math.sqrt(3) * (HEX_RADIUS + 0.8);

  scene.fog = new THREE.Fog(0x5ec8ff, arenaR * 1.6, arenaR * 3.2);
  scene.background = new THREE.Color(0x5ec8ff);

  const hemi = new THREE.HemisphereLight(0xc8ecff, 0xffd090, 0.95);
  scene.add(hemi);
  disposables.push(hemi);

  const sun = new THREE.DirectionalLight(0xfff6e8, 1.15);
  sun.position.set(90, 160, 70);
  sun.castShadow = false;
  scene.add(sun);
  disposables.push(sun);

  const fill = new THREE.AmbientLight(0xfff0d8, 0.35);
  scene.add(fill);
  disposables.push(fill);

  // Few near cloud puffs under / around the stack (not a sky kingdom)
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (let i = 0; i < 10; i++) {
    const puff = new THREE.Group();
    const n = 2 + (i % 2);
    for (let j = 0; j < n; j++) {
      const s = 14 + ((i * 7 + j * 11) % 18);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(s, 6, 5), cloudMat);
      ball.position.set((j - 0.6) * s * 0.6, (j % 2) * 5, (j - 0.5) * 4);
      ball.frustumCulled = true;
      puff.add(ball);
    }
    const ang = (i / 10) * Math.PI * 2;
    const rad = arenaR * (0.55 + (i % 3) * 0.12);
    const yBand = -HEX_LAYER_COUNT * LAYER_GAP - 40 - (i % 4) * 14;
    puff.position.set(Math.cos(ang) * rad, yBand, Math.sin(ang) * rad * 0.9);
    puff.scale.setScalar(0.7 + (i % 3) * 0.12);
    root.add(puff);
    const drive = puff.children[0] as THREE.Mesh;
    clouds.push(drive);
    drive.userData.base = puff.position.clone();
    drive.userData.puff = puff;
    drive.userData.phase = i * 0.7;
  }

  // Soft cloud plate under the arena (small — not endless sea)
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(arenaR * 1.35, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe8f6ff,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
    })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -HEX_LAYER_COUNT * LAYER_GAP - 90;
  sea.frustumCulled = true;
  root.add(sea);

  // Minimal support shafts under the bottom rung (read as a platform, not a kingdom)
  const pillarMat = new THREE.MeshBasicMaterial({ color: 0x7a6a58 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const r = arenaR * 0.42;
    const h = 36;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3, h, 5), pillarMat);
    p.position.set(
      Math.cos(a) * r,
      -(HEX_LAYER_COUNT - 1) * LAYER_GAP - h * 0.5 - 8,
      Math.sin(a) * r
    );
    p.castShadow = false;
    p.frustumCulled = true;
    root.add(p);
  }

  scene.add(root);

  return {
    root,
    clouds,
    update(t: number) {
      for (const c of clouds) {
        const puff = c.userData.puff as THREE.Group;
        const base = c.userData.base as THREE.Vector3;
        const phase = c.userData.phase as number;
        puff.position.x = base.x + Math.sin(t * 0.12 + phase) * 8;
        puff.position.z = base.z + Math.cos(t * 0.1 + phase) * 6;
        puff.position.y = base.y + Math.sin(t * 0.35 + phase) * 3;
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
