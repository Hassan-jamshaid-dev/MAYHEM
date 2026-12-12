import * as THREE from 'three';
import {
  HEX_FALL_DELAY_MS,
  HEX_LAYER_COUNT,
  HEX_RADIUS,
  HEX_SIZE,
  type GameStateSnapshot,
} from '@mayhem/shared';
import { Sfx } from '../sfx';
import {
  getHexEdgeGeometry,
  getHexGeometry,
  LAYER_GAP,
  simToWorld,
  TILE_THICKNESS,
  disposeSharedGeometry,
} from './hexGeometry';
import { tilePaletteColor, warnProgress, warnVisual } from './palette';
import { StickFigure } from './StickFigure';
import { buildSkyKingdom } from './SkyKingdom';

/** Online follow camera (third-person chase). */
const FOLLOW_FOV = 48;
const FOLLOW_HEIGHT = 130;
const FOLLOW_DIST = 175;

/**
 * Offline overview — steeper, closer so all layers read and players aren't
 * buried behind hex faces. Scaled from arena extent.
 */
const OVERVIEW_FOV = 42;
const OVERVIEW_HEIGHT_SCALE = 1.05;
const OVERVIEW_DIST_SCALE = 1.05;
const OVERVIEW_LOOK_Y_FACTOR = 0.42;
/** Lift feet slightly above tile top so figures aren't sunk in bevels. */
const PLAYER_Y_LIFT = TILE_THICKNESS * 0.5 + 3;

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
  rim: THREE.LineSegments;
  rimMat: THREE.LineBasicMaterial;
  baseColor: THREE.Color;
  layer: number;
  x: number;
  z: number;
  solid: boolean;
  fallingAt: number | null;
  warnSeen: boolean;
  occupied: boolean;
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
  private playerRoot = new THREE.Group();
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
  private camPos = new THREE.Vector3(0, 140, 180);
  /** Offline / local multiplayer: high overview; online keeps follow chase. */
  private overviewCamera = false;
  private tmpColor = new THREE.Color();
  private tmpHsl = { h: 0, s: 0, l: 0 };
  private tmpWarm = new THREE.Color(0xff8c00);
  private tmpCyan = new THREE.Color(0x3dbfff);
  private tmpBlended = new THREE.Vector3();
  private disposed = false;
  private width = 960;
  private height = 600;
  private particleGeo = new THREE.SphereGeometry(2.0, 5, 4);
  private particleMatPool: THREE.MeshBasicMaterial[] = [];
  /** Shared rail materials — one draw-style per color, many meshes. */
  private railMats: THREE.MeshStandardMaterial[] = [];

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: width * height < 700_000,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(this.pickPixelRatio(width, height));
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    // Shadows off — huge win; stick figures use emissive + outlines instead
    this.renderer.shadowMap.enabled = false;

    this.camera = new THREE.PerspectiveCamera(FOLLOW_FOV, width / height, 2, 900);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.sky = buildSkyKingdom(this.scene);
    this.tileRoot.frustumCulled = false;
    this.playerRoot.name = 'players';
    this.playerRoot.renderOrder = 10;
    this.scene.add(this.tileRoot);
    this.scene.add(this.railRoot);
    this.scene.add(this.playerRoot);
    this.buildRails();
  }

  private pickPixelRatio(width: number, height: number): number {
    const area = width * height;
    const cap = area > 1_200_000 ? 1.15 : area > 700_000 ? 1.35 : 1.5;
    return Math.min(window.devicePixelRatio || 1, cap);
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.pickPixelRatio(width, height));
    this.renderer.setSize(width, height, false);
  }

  setLocalPlayers(ids: string[]) {
    this.localIds = new Set(ids);
  }

  /** Offline local multiplayer uses a high overview; online keeps chase follow. */
  setOverviewCamera(enabled: boolean) {
    if (this.overviewCamera === enabled) return;
    this.overviewCamera = enabled;
    this.camera.fov = enabled ? OVERVIEW_FOV : FOLLOW_FOV;
    this.camera.updateProjectionMatrix();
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
          this.burst(t.x, t.y, t.layer, 0xffd200, 4);
          Sfx.pop();
        }
      }

      if (!t.solid && (this.lastFalling.has(t.key) || this.knownSolid.has(t.key))) {
        this.spawnFalling(vis);
        this.burst(t.x, t.y, t.layer, 0xb24bff, 6);
        this.burst(t.x, t.y, t.layer, 0xff8c00, 4);
        this.lastFalling.delete(t.key);
        this.knownSolid.delete(t.key);
        this.shake = Math.max(this.shake, 0.18);
        Sfx.vanish();
        vis.mesh.visible = false;
      }
    }

    for (const vis of this.tiles.values()) vis.occupied = false;

    for (const [key, vis] of this.tiles) {
      if (!liveKeys.has(key)) {
        vis.mat.dispose();
        vis.rimMat.dispose();
        vis.mesh.removeFromParent();
        this.tiles.delete(key);
      }
    }

    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      let ip = this.players.get(p.id);
      const layer = p.layer ?? 0;
      const world = simToWorld(p.x, p.y, layer);
      world.y += PLAYER_Y_LIFT;

      let best: TileVisual | null = null;
      let bestD = 28;
      for (const vis of this.tiles.values()) {
        if (!vis.solid || vis.layer !== layer) continue;
        const d = Math.hypot(vis.x - p.x, vis.z - p.y);
        if (d < bestD) {
          bestD = d;
          best = vis;
        }
      }
      if (best && p.alive) best.occupied = true;

      if (!ip) {
        const fig = new StickFigure(p.color, p.displayName);
        fig.group.position.copy(world);
        this.playerRoot.add(fig.group);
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
        this.shake = Math.max(this.shake, 0.14);
        this.burst(p.x, p.y, layer, 0xffe86a, 5);
        Sfx.land();
      }
      ip.layer = layer;
      this.lastPlayerLayer.set(p.id, layer);

      if (this.lastAlive.get(p.id) && !p.alive) {
        this.burst(p.x, p.y, layer, 0xff3b3b, 8);
        this.shake = Math.max(this.shake, 0.22);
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
    this.elapsedMs += dt * 1000;

    this.sky.update(this.timeAcc, dt);
    this.updateTiles(dt);
    this.updateFalling(dt);
    this.updateParticles(dt);
    this.updatePlayers(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    for (const vis of this.tiles.values()) {
      vis.mat.dispose();
      vis.rimMat.dispose();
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
    for (const p of this.particles) {
      p.mesh.removeFromParent();
      const mat = p.mesh.material as THREE.MeshBasicMaterial;
      this.particleMatPool.push(mat);
    }
    this.particles = [];
    this.particleGeo.dispose();
    for (const m of this.particleMatPool) m.dispose();
    this.particleMatPool = [];
    for (const m of this.railMats) m.dispose();
    this.railMats = [];
    this.railRoot.traverse((o) => {
      if (o instanceof THREE.InstancedMesh || o instanceof THREE.Mesh) {
        o.geometry.dispose();
      }
    });
    this.railRoot.clear();
    this.sky.dispose();
    disposeSharedGeometry();
    this.renderer.dispose();
  }

  private createTile(t: TileSnap): TileVisual {
    const baseHex = tilePaletteColor(t.key);
    // Standard (no clearcoat) — major GPU win vs MeshPhysicalMaterial
    const mat = new THREE.MeshStandardMaterial({
      color: baseHex,
      roughness: 0.35,
      metalness: 0.1,
      emissive: baseHex,
      emissiveIntensity: 0.18,
      transparent: true,
      opacity: 1,
    });
    const mesh = new THREE.Mesh(getHexGeometry(), mat);
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.frustumCulled = true;
    mesh.matrixAutoUpdate = true;

    const rimMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.45,
    });
    const rim = new THREE.LineSegments(getHexEdgeGeometry(), rimMat);
    rim.frustumCulled = true;
    mesh.add(rim);

    const pos = simToWorld(t.x, t.y, t.layer);
    mesh.position.copy(pos);
    this.tileRoot.add(mesh);
    return {
      key: t.key,
      mesh,
      mat,
      rim,
      rimMat,
      baseColor: new THREE.Color(baseHex),
      layer: t.layer,
      x: t.x,
      z: t.y,
      solid: t.solid,
      fallingAt: t.fallingAt,
      warnSeen: !!t.fallingAt,
      occupied: false,
    };
  }

  private updateTiles(dt: number) {
    const t = this.timeAcc;
    for (const vis of this.tiles.values()) {
      if (!vis.solid || !vis.mesh.visible) continue;
      const progress = warnProgress(this.elapsedMs, vis.fallingAt, this.fallDelayMs);

      // Hot path: skip heavy HSL when idle & unoccupied
      if (progress <= 0 && !vis.occupied) {
        if (vis.mat.opacity !== 1) vis.mat.opacity = 1;
        if (vis.mat.emissiveIntensity !== 0.18) {
          vis.mat.color.copy(vis.baseColor);
          vis.mat.emissive.copy(vis.baseColor);
          vis.mat.emissiveIntensity = 0.18;
          vis.rimMat.color.setHex(0xe8f4ff);
          vis.rimMat.opacity = 0.4;
        }
        const baseY = -vis.layer * LAYER_GAP;
        if (vis.mesh.position.y !== baseY) vis.mesh.position.y = baseY;
        if (vis.mesh.rotation.x !== 0) {
          vis.mesh.rotation.x = 0;
          vis.mesh.rotation.z = 0;
          vis.mesh.scale.set(1, 1, 1);
        }
        continue;
      }

      const w = warnVisual(progress);

      this.tmpColor.copy(vis.baseColor);
      this.tmpColor.getHSL(this.tmpHsl);
      this.tmpHsl.s *= 1 - w.desat * 0.82;
      this.tmpHsl.l = THREE.MathUtils.lerp(this.tmpHsl.l, 0.58, w.desat * 0.4);
      this.tmpColor.setHSL(this.tmpHsl.h, this.tmpHsl.s, this.tmpHsl.l);
      if (progress > 0) {
        this.tmpColor.lerp(this.tmpWarm, w.urgency * 0.72 + w.soft * 0.22);
      }
      if (vis.occupied && progress <= 0) {
        this.tmpColor.lerp(this.tmpCyan, 0.35);
      }
      vis.mat.color.copy(this.tmpColor);

      const pulse = progress > 0 ? 0.5 + Math.sin(t * (15 + w.urgency * 14)) * 0.5 : 0;
      const occPulse = vis.occupied ? 0.5 + Math.sin(t * 10) * 0.5 : 0;
      vis.mat.opacity = w.opacity * (progress > 0 ? 0.68 + pulse * 0.3 : 1);
      vis.mat.emissive.copy(this.tmpColor);
      vis.mat.emissiveIntensity =
        0.18 +
        w.soft * 0.35 +
        w.urgency * (0.45 + pulse * 0.55) +
        (vis.occupied ? 0.3 + occPulse * 0.3 : 0);

      vis.rimMat.color.setHex(
        progress > 0.55 ? 0xffe86a : vis.occupied ? 0xffffff : 0xe8f4ff
      );
      vis.rimMat.opacity = 0.35 + (vis.occupied ? 0.3 : 0) + w.urgency * 0.4 + pulse * 0.15;

      const wob =
        progress > 0 ? Math.sin(t * 24 + vis.x * 0.05) * w.wobble * 0.42 : 0;
      vis.mesh.position.y = -vis.layer * LAYER_GAP + wob;
      vis.mesh.rotation.x = progress > 0 ? Math.sin(t * 19) * w.urgency * 0.1 : 0;
      vis.mesh.rotation.z = progress > 0 ? Math.cos(t * 17) * w.urgency * 0.1 : 0;
      const pop = progress > 0 ? 1 + Math.sin(t * 22) * w.pulse * 0.055 : 1;
      vis.mesh.scale.set(pop, 1 - w.urgency * 0.12, pop);
    }
    void dt;
  }

  private spawnFalling(vis: TileVisual) {
    // Cap simultaneous debris meshes
    if (this.falling.length > 24) {
      const old = this.falling.shift();
      if (old) {
        old.mat.dispose();
        old.mesh.removeFromParent();
      }
    }
    const mat = vis.mat.clone();
    mat.transparent = true;
    mat.opacity = 0.95;
    const mesh = new THREE.Mesh(getHexGeometry(), mat);
    mesh.position.copy(vis.mesh.position);
    mesh.rotation.copy(vis.mesh.rotation);
    mesh.castShadow = false;
    this.tileRoot.add(mesh);
    this.falling.push({
      mesh,
      mat,
      vx: (Math.random() - 0.5) * 55,
      vy: -35 - Math.random() * 40,
      vz: (Math.random() - 0.5) * 55,
      spin: new THREE.Vector3(
        (Math.random() - 0.5) * 5.5,
        (Math.random() - 0.5) * 4,
        (Math.random() - 0.5) * 5.5
      ),
      life: 0.9,
      maxLife: 0.9,
    });

    this.burst(vis.x, vis.z, vis.layer, vis.baseColor.getHex(), 5);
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
    if (this.particles.length > 60) count = Math.min(count, 2);
    const origin = simToWorld(x, z, layer);
    origin.y += 4;
    const n = Math.min(count, 8);
    for (let i = 0; i < n; i++) {
      let mat = this.particleMatPool.pop();
      if (!mat) mat = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false });
      mat.color.setHex(color);
      mat.opacity = 1;
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      mesh.scale.setScalar(0.55 + Math.random() * 0.7);
      mesh.frustumCulled = true;
      this.scene.add(mesh);
      const a = Math.random() * Math.PI * 2;
      const sp = 35 + Math.random() * 70;
      this.particles.push({
        mesh,
        vx: Math.cos(a) * sp,
        vy: 35 + Math.random() * 60,
        vz: Math.sin(a) * sp,
        life: 0.32 + Math.random() * 0.22,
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
      mat.opacity = Math.max(0, p.life * 2.4);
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
      this.tmpBlended.copy(ip.target);
      this.tmpBlended.y = -ip.renderLayer * LAYER_GAP + PLAYER_Y_LIFT;
      const speed = Math.hypot(ip.vx, ip.vy);
      ip.figure.update(dt, this.tmpBlended, ip.vx, ip.vy, speed, ip.alive);
    }
  }

  private updateCamera(dt: number) {
    if (this.overviewCamera) {
      this.updateOverviewCamera(dt);
    } else {
      this.updateFollowCamera(dt);
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.8);
      shakeX = (Math.random() - 0.5) * this.shake * 5;
      shakeY = (Math.random() - 0.5) * this.shake * 3.5;
    }

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camTarget);
  }

  /** Steeper overview — stack fills frame; players less occluded by hex faces. */
  private updateOverviewCamera(dt: number) {
    const focus = new THREE.Vector3();
    let n = 0;
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      focus.add(ip.figure.group.position);
      n++;
    }
    const desiredTarget = new THREE.Vector3(
      0,
      -this.layerCount * LAYER_GAP * OVERVIEW_LOOK_Y_FACTOR,
      0
    );
    if (n > 0) {
      focus.multiplyScalar(1 / n);
      desiredTarget.x = focus.x * 0.18;
      desiredTarget.z = focus.z * 0.18;
      // Bias look slightly upward so stick figures sit above hex tops in frame
      desiredTarget.y += 12;
    }
    this.camTarget.lerp(desiredTarget, Math.min(1, dt * 2.4));

    const extent = HEX_SIZE * Math.sqrt(3) * Math.max(HEX_RADIUS, 4);
    const orbit = Math.sin(this.timeAcc * 0.08) * 6;
    const desiredPos = new THREE.Vector3(
      this.camTarget.x + orbit,
      extent * OVERVIEW_HEIGHT_SCALE + this.layerCount * 6,
      this.camTarget.z + extent * OVERVIEW_DIST_SCALE
    );
    this.camPos.lerp(desiredPos, Math.min(1, dt * 1.8));
  }

  /** Third-person chase behind local / living players (online). */
  private updateFollowCamera(dt: number) {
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
    desiredTarget.y += 14;
    this.camTarget.lerp(desiredTarget, Math.min(1, dt * 3.5));

    const orbit = Math.sin(this.timeAcc * 0.18) * 14;
    const desiredPos = new THREE.Vector3(
      this.camTarget.x + orbit,
      this.camTarget.y + FOLLOW_HEIGHT,
      this.camTarget.z + FOLLOW_DIST
    );
    this.camPos.lerp(desiredPos, Math.min(1, dt * 2.2));
  }

  private buildRails() {
    const radius = HEX_SIZE * Math.sqrt(3) * (HEX_RADIUS + 0.55);
    const barMat = new THREE.MeshStandardMaterial({
      roughness: 0.42,
      metalness: 0.18,
      emissive: 0x221510,
      emissiveIntensity: 0.12,
    });
    const postMat = new THREE.MeshStandardMaterial({
      color: 0x6b3ab5,
      roughness: 0.42,
      metalness: 0.16,
      emissive: 0x3a1a70,
      emissiveIntensity: 0.22,
    });
    this.railMats = [barMat, postMat];

    // Instanced rail bars + posts — 2 draw calls instead of ~80 meshes
    const segs = 16;
    const barGeo = new THREE.BoxGeometry(1, 3.6, 3.6);
    const postGeo = new THREE.CylinderGeometry(1.5, 1.5, 14, 5);
    const barInst = new THREE.InstancedMesh(barGeo, barMat, segs);
    const postInst = new THREE.InstancedMesh(postGeo, postMat, segs);
    const dummy = new THREE.Object3D();
    const cYellow = new THREE.Color(0xffd200);
    const cPurple = new THREE.Color(0x6b3ab5);
    const cBlue = new THREE.Color(0x3dbfff);

    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const len = radius * Math.sin(Math.PI / segs) * 2;

      dummy.position.set(Math.cos(mid) * radius, 6, Math.sin(mid) * radius);
      dummy.rotation.set(0, -mid + Math.PI / 2, 0);
      dummy.scale.set(len * 0.96, 1, 1);
      dummy.updateMatrix();
      barInst.setMatrixAt(i, dummy.matrix);
      barInst.setColorAt(i, i % 3 === 0 ? cYellow : i % 3 === 1 ? cPurple : cBlue);

      dummy.position.set(Math.cos(a0) * radius, 2.5, Math.sin(a0) * radius);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    }

    barInst.instanceMatrix.needsUpdate = true;
    if (barInst.instanceColor) barInst.instanceColor.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    barInst.castShadow = false;
    postInst.castShadow = false;
    barInst.frustumCulled = true;
    postInst.frustumCulled = true;

    this.railRoot.add(barInst, postInst);
  }
}
