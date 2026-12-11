import * as THREE from 'three';
import {
  HEX_FALL_DELAY_MS,
  HEX_LAYER_COUNT,
  HEX_SIZE,
  type GameStateSnapshot,
} from '@mayhem/shared';
import { Sfx } from '../sfx';
import { getHexGeometry, LAYER_GAP, simToWorld, TILE_THICKNESS } from './hexGeometry';
import { tilePaletteColor, warnProgress, warnVisual } from './palette';
import { StickFigure } from './StickFigure';
import { buildSkyKingdom } from './SkyKingdom';

type TileSnap = {
  key: string;
  x: number;
  y: number;
  layer: number;
  solid: boolean;
  fallingAt: number | null;
};

type TileVisual = {
  key: string;
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
  layer: number;
  x: number;
  z: number;
  solid: boolean;
  fallingAt: number | null;
  warnSeen: boolean;
};

type FallingDebris = {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vx: number;
  vy: number;
  vz: number;
  spin: THREE.Vector3;
  life: number;
  maxLife: number;
};

type BurstParticle = {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  life: number;
};

type PlayerInterp = {
  id: string;
  figure: StickFigure;
  target: THREE.Vector3;
  prev: THREE.Vector3;
  layer: number;
  renderLayer: number;
  alive: boolean;
  vx: number;
  vy: number;
};

export class HexFallScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  private tiles = new Map<string, TileVisual>();
  private players = new Map<string, PlayerInterp>();
  private falling: FallingDebris[] = [];
  private particles: BurstParticle[] = [];
  private sky: ReturnType<typeof buildSkyKingdom>;
  private tileRoot = new THREE.Group();
  private railRoot = new THREE.Group();
  private clock = new THREE.Clock();
  private timeAcc = 0;
  private localIds = new Set<string>();
  private lastFalling = new Set<string>();
  private knownSolid = new Set<string>();
  private lastPlayerLayer = new Map<string, number>();
  private lastAlive = new Map<string, boolean>();
  private shake = 0;
  private elapsedMs = 0;
  fallDelayMs = HEX_FALL_DELAY_MS;
  private layerCount = HEX_LAYER_COUNT;
  private camTarget = new THREE.Vector3(0, 20, 0);
  private camPos = new THREE.Vector3(0, 160, 220);
  private tmpColor = new THREE.Color();
  private tmpHsl = { h: 0, s: 0, l: 0 };
  private disposed = false;
  private width = 960;
  private height = 600;
  private particleGeo = new THREE.SphereGeometry(2.2, 6, 5);
  private particleMatPool: THREE.MeshBasicMaterial[] = [];

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.camera = new THREE.PerspectiveCamera(48, width / height, 2, 1200);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.sky = buildSkyKingdom(this.scene);
    this.scene.add(this.tileRoot);
    this.scene.add(this.railRoot);
    this.buildRails();
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  setLocalPlayers(ids: string[]) {
    this.localIds = new Set(ids);
  }

  applyState(state: GameStateSnapshot) {
    if (this.disposed || state.gameId !== 'hex_fall') return;

    const ents = state.entities as {
      tiles?: TileSnap[];
      elapsedMs?: number;
      fallDelayMs?: number;
      layerCount?: number;
    };
    this.elapsedMs = ents.elapsedMs ?? this.elapsedMs;
    this.fallDelayMs = ents.fallDelayMs ?? HEX_FALL_DELAY_MS;
    this.layerCount = ents.layerCount ?? HEX_LAYER_COUNT;

    const tiles = ents.tiles ?? [];
    const liveKeys = new Set<string>();

    for (const t of tiles) {
      liveKeys.add(t.key);
      let vis = this.tiles.get(t.key);
      if (!vis) {
        vis = this.createTile(t);
        this.tiles.set(t.key, vis);
      }
      vis.solid = t.solid;
      vis.fallingAt = t.fallingAt;
      vis.mesh.visible = t.solid;

      if (t.solid) this.knownSolid.add(t.key);

      if (t.fallingAt && !vis.warnSeen) {
        vis.warnSeen = true;
        if (!this.lastFalling.has(t.key)) {
          this.lastFalling.add(t.key);
          this.burst(t.x, t.y, t.layer, 0xffd200, 8);
          Sfx.pop();
        }
      }

      if (!t.solid && (this.lastFalling.has(t.key) || this.knownSolid.has(t.key))) {
        this.spawnFalling(vis);
        this.burst(t.x, t.y, t.layer, 0xb24bff, 14);
        this.burst(t.x, t.y, t.layer, 0xff8c00, 8);
        this.burst(t.x, t.y, t.layer, vis.baseColor.getHex(), 6);
        this.lastFalling.delete(t.key);
        this.knownSolid.delete(t.key);
        this.shake = Math.max(this.shake, 0.22);
        Sfx.vanish();
        vis.mesh.visible = false;
      }
    }

    // Remove tiles no longer in snapshot
    for (const [key, vis] of this.tiles) {
      if (!liveKeys.has(key)) {
        vis.mat.dispose();
        vis.mesh.removeFromParent();
        this.tiles.delete(key);
      }
    }

    // Players
    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      let ip = this.players.get(p.id);
      const layer = p.layer ?? 0;
      const world = simToWorld(p.x, p.y, layer);
      world.y += TILE_THICKNESS * 0.5;

      if (!ip) {
        const fig = new StickFigure(p.color, p.displayName);
        fig.group.position.copy(world);
        this.scene.add(fig.group);
        ip = {
          id: p.id,
          figure: fig,
          target: world.clone(),
          prev: world.clone(),
          layer,
          renderLayer: layer,
          alive: p.alive,
          vx: p.vx,
          vy: p.vy,
        };
        this.players.set(p.id, ip);
        this.lastPlayerLayer.set(p.id, layer);
        this.lastAlive.set(p.id, p.alive);
      }

      ip.prev.copy(ip.target);
      ip.target.copy(world);
      ip.vx = p.vx;
      ip.vy = p.vy;
      ip.alive = p.alive;
      ip.figure.setLocalHighlight(this.localIds.has(p.id));

      const prevLayer = this.lastPlayerLayer.get(p.id) ?? layer;
      if (layer > prevLayer) {
        ip.figure.landSquash();
        this.shake = Math.max(this.shake, 0.16);
        this.burst(p.x, p.y, layer, 0xffe86a, 10);
        Sfx.land();
      }
      ip.layer = layer;
      this.lastPlayerLayer.set(p.id, layer);

      if (this.lastAlive.get(p.id) && !p.alive) {
        this.burst(p.x, p.y, layer, 0xff3b3b, 16);
        this.shake = Math.max(this.shake, 0.28);
        Sfx.vanish();
      }
      this.lastAlive.set(p.id, p.alive);
    }

    for (const [id, ip] of this.players) {
      if (!seen.has(id)) {
        ip.figure.dispose();
        this.players.delete(id);
      }
    }
  }

  tick = () => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.timeAcc += dt;
    // Advance client-side clock between snapshots for smooth fade
    this.elapsedMs += dt * 1000;

    this.sky.update(this.timeAcc, dt);
    this.updateTiles(dt);
    this.updateFalling(dt);
    this.updateParticles(dt);
    this.updatePlayers(dt);
    this.updateCamera(dt);

    const crown = this.sky.root.getObjectByName('victoryCrown');
    if (crown) {
      crown.rotation.y = this.timeAcc * 0.6;
      crown.position.y = 78 + Math.sin(this.timeAcc * 2) * 3;
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    for (const vis of this.tiles.values()) {
      vis.mat.dispose();
      vis.mesh.removeFromParent();
    }
    this.tiles.clear();
    for (const ip of this.players.values()) ip.figure.dispose();
    this.players.clear();
    for (const f of this.falling) {
      f.mat.dispose();
      f.mesh.removeFromParent();
    }
    this.falling = [];
    for (const p of this.particles) p.mesh.removeFromParent();
    this.particles = [];
    this.particleGeo.dispose();
    for (const m of this.particleMatPool) m.dispose();
    this.sky.dispose();
    this.renderer.dispose();
  }

  private createTile(t: TileSnap): TileVisual {
    const baseHex = tilePaletteColor(t.key);
    const mat = new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.28,
      metalness: 0.18,
      emissive: baseHex,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(getHexGeometry(), mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    const pos = simToWorld(t.x, t.y, t.layer);
    mesh.position.copy(pos);
    this.tileRoot.add(mesh);
    return {
      key: t.key,
      mesh,
      mat,
      baseColor: new THREE.Color(baseHex),
      layer: t.layer,
      x: t.x,
      z: t.y,
      solid: t.solid,
      fallingAt: t.fallingAt,
      warnSeen: !!t.fallingAt,
    };
  }

  private updateTiles(dt: number) {
    const t = this.timeAcc;
    for (const vis of this.tiles.values()) {
      if (!vis.solid || !vis.mesh.visible) continue;
      const progress = warnProgress(this.elapsedMs, vis.fallingAt, this.fallDelayMs);
      const w = warnVisual(progress);

      // Desaturate + warm toward orange as danger rises
      this.tmpColor.copy(vis.baseColor);
      this.tmpColor.getHSL(this.tmpHsl);
      this.tmpHsl.s *= 1 - w.desat * 0.75;
      this.tmpHsl.l = THREE.MathUtils.lerp(this.tmpHsl.l, 0.55, w.desat * 0.35);
      this.tmpColor.setHSL(this.tmpHsl.h, this.tmpHsl.s, this.tmpHsl.l);
      if (progress > 0) {
        const warm = new THREE.Color(0xff8c00);
        this.tmpColor.lerp(warm, w.urgency * 0.65 + w.soft * 0.2);
      }
      vis.mat.color.copy(this.tmpColor);

      const pulse = progress > 0 ? 0.5 + Math.sin(t * (14 + w.urgency * 12)) * 0.5 : 0;
      vis.mat.opacity = w.opacity * (progress > 0 ? 0.72 + pulse * 0.28 : 1);
      vis.mat.emissive.copy(this.tmpColor);
      vis.mat.emissiveIntensity =
        0.16 + w.soft * 0.35 + w.urgency * (0.4 + pulse * 0.55);

      // Readable wobble + settle as time runs out
      const wob =
        progress > 0
          ? Math.sin(t * 22 + vis.x * 0.05) * w.wobble * 0.35
          : 0;
      vis.mesh.position.y = -vis.layer * LAYER_GAP + wob;
      vis.mesh.rotation.x = progress > 0 ? Math.sin(t * 18) * w.urgency * 0.08 : 0;
      vis.mesh.rotation.z = progress > 0 ? Math.cos(t * 16) * w.urgency * 0.08 : 0;
      const pop = progress > 0 ? 1 + Math.sin(t * 20) * w.pulse * 0.04 : 1;
      vis.mesh.scale.set(pop, 1 - w.urgency * 0.08, pop);
    }
    void dt;
  }

  private spawnFalling(vis: TileVisual) {
    const mat = vis.mat.clone();
    mat.transparent = true;
    mat.opacity = 0.95;
    const mesh = new THREE.Mesh(getHexGeometry(), mat);
    mesh.position.copy(vis.mesh.position);
    mesh.rotation.copy(vis.mesh.rotation);
    this.tileRoot.add(mesh);
    this.falling.push({
      mesh,
      mat,
      vx: (Math.random() - 0.5) * 40,
      vy: -20 - Math.random() * 30,
      vz: (Math.random() - 0.5) * 40,
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 3,
        (Math.random() - 0.5) * 4
      ),
      life: 0.95,
      maxLife: 0.95,
    });

    // Shard particles
    for (let i = 0; i < 6; i++) {
      this.burst(vis.x, vis.z, vis.layer, vis.baseColor.getHex(), 1);
    }
  }

  private updateFalling(dt: number) {
    for (let i = this.falling.length - 1; i >= 0; i--) {
      const f = this.falling[i];
      f.life -= dt;
      f.vy -= 220 * dt;
      f.mesh.position.x += f.vx * dt;
      f.mesh.position.y += f.vy * dt;
      f.mesh.position.z += f.vz * dt;
      f.mesh.rotation.x += f.spin.x * dt;
      f.mesh.rotation.y += f.spin.y * dt;
      f.mesh.rotation.z += f.spin.z * dt;
      f.mat.opacity = Math.max(0, (f.life / f.maxLife) * 0.95);
      const s = 0.7 + (f.life / f.maxLife) * 0.3;
      f.mesh.scale.setScalar(s);
      if (f.life <= 0) {
        f.mat.dispose();
        f.mesh.removeFromParent();
        this.falling.splice(i, 1);
      }
    }
  }

  private burst(x: number, z: number, layer: number, color: number, count: number) {
    const origin = simToWorld(x, z, layer);
    origin.y += 4;
    for (let i = 0; i < count; i++) {
      let mat = this.particleMatPool.pop();
      if (!mat) mat = new THREE.MeshBasicMaterial({ transparent: true });
      mat.color.setHex(color);
      mat.opacity = 1;
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.6 + Math.random() * 0.8);
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const sp = 40 + Math.random() * 90;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * sp,
        vy: 40 + Math.random() * 80,
        vz: Math.sin(a) * sp,
        life: 0.45 + Math.random() * 0.35,
      });
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.vy -= 280 * dt;
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, p.life * 2);
      if (p.life <= 0) {
        p.mesh.removeFromParent();
        this.particleMatPool.push(mat);
        this.particles.splice(i, 1);
      }
    }
  }

  private updatePlayers(dt: number) {
    for (const ip of this.players.values()) {
      ip.renderLayer += (ip.layer - ip.renderLayer) * Math.min(1, dt * 7);
      // Blend target Y with interpolated layer for smooth drops
      const blended = ip.target.clone();
      blended.y = -ip.renderLayer * LAYER_GAP + TILE_THICKNESS * 0.5;
      const speed = Math.hypot(ip.vx, ip.vy);
      ip.figure.update(dt, blended, ip.vx, ip.vy, speed, ip.alive);
    }
  }

  private updateCamera(dt: number) {
    // Follow average of local (or all living) players with orbit feel
    const focus = new THREE.Vector3();
    let n = 0;
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      if (this.localIds.size && !this.localIds.has(ip.id)) continue;
      focus.add(ip.figure.group.position);
      n++;
    }
    if (n === 0) {
      for (const ip of this.players.values()) {
        if (!ip.alive) continue;
        focus.add(ip.figure.group.position);
        n++;
      }
    }
    if (n > 0) focus.multiplyScalar(1 / n);
    else focus.set(0, 0, 0);

    const desiredTarget = focus.clone();
    desiredTarget.y += 8;
    this.camTarget.lerp(desiredTarget, Math.min(1, dt * 3.5));

    const orbit = Math.sin(this.timeAcc * 0.18) * 18;
    const desiredPos = new THREE.Vector3(
      this.camTarget.x + orbit,
      this.camTarget.y + 145,
      this.camTarget.z + 210
    );
    this.camPos.lerp(desiredPos, Math.min(1, dt * 2.2));

    let shakeX = 0;
    let shakeY = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      shakeX = (Math.random() - 0.5) * this.shake * 6;
      shakeY = (Math.random() - 0.5) * this.shake * 4;
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camTarget);
  }

  private buildRails() {
    // Yellow/purple safety railing ring around top layer
    const radius = HEX_SIZE * 5.6;
    const yellow = new THREE.MeshStandardMaterial({
      color: 0xffd200,
      roughness: 0.4,
      metalness: 0.25,
      emissive: 0xffa800,
      emissiveIntensity: 0.2,
    });
    const purple = new THREE.MeshStandardMaterial({
      color: 0x6b3ab5,
      roughness: 0.4,
      metalness: 0.2,
      emissive: 0x3a1a70,
      emissiveIntensity: 0.25,
    });
    const ring = new THREE.Group();
    for (let i = 0; i < 24; i++) {
      const a0 = (i / 24) * Math.PI * 2;
      const a1 = ((i + 1) / 24) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const len = radius * Math.sin(Math.PI / 24) * 2;
      const bar = new THREE.Mesh(
        new THREE.BoxGeometry(len * 0.95, 3.2, 3.2),
        i % 2 === 0 ? yellow : purple
      );
      bar.position.set(Math.cos(mid) * radius, 6, Math.sin(mid) * radius);
      bar.rotation.y = -mid + Math.PI / 2;
      ring.add(bar);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 14, 6), purple);
      post.position.set(Math.cos(a0) * radius, 2, Math.sin(a0) * radius);
      ring.add(post);
    }
    this.railRoot.add(ring);
  }
}
