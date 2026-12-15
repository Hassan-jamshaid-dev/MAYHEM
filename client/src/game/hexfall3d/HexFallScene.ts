import * as THREE from 'three';
import {
  HEX_FALL_DELAY_MS,
  HEX_LAYER_COUNT,
  HEX_MOVE_SPEED,
  HEX_RADIUS,
  HEX_SIZE,
  type GameStateSnapshot,
} from '@mayhem/shared';
import { getHeldKeys, retainHeldKeys } from '../../hooks/heldKeys';
import { moveDirFromHeld } from '../../hooks/useKeyboardInput';
import { Sfx } from '../sfx';
import {
  getHexGeometry,
  getHexOutlineGeometry,
  LAYER_GAP,
  simToWorld,
  TILE_OUTLINE_SCALE,
  TILE_THICKNESS,
  disposeSharedGeometry,
} from './hexGeometry';
import { tilePaletteColor, warnProgress, warnVisual } from './palette';
import { StickFigure } from './StickFigure';
import { buildSkyKingdom } from './SkyKingdom';

/** Online follow camera (third-person chase). */
const FOLLOW_FOV = 48;
const FOLLOW_HEIGHT = 125;
const FOLLOW_DIST = 168;

/** Offline overview — very wide / pulled back so all players + all layers are visible. */
const OVERVIEW_FOV = 62;
const OVERVIEW_HEIGHT_SCALE = 1.05;
const OVERVIEW_DIST_SCALE = 1.15;
const OVERVIEW_LOOK_Y_FACTOR = 0.45;
const PLAYER_Y_LIFT = TILE_THICKNESS * 0.5 + 3.5;

/** ~169 hexes/layer × 4 layers + headroom */
const MAX_TILES = 800;
const MAX_FALLING = 18;
const MAX_PARTICLES = 28;
/** Cap DPR aggressively on phones — Hex Fall is fill-rate heavy. */
function pixelRatioCap(): number {
  if (typeof window === 'undefined') return 1.25;
  const dpr = window.devicePixelRatio || 1;
  const coarse =
    window.matchMedia('(pointer: coarse)').matches ||
    window.matchMedia('(hover: none)').matches ||
    window.innerWidth < 768;
  if (coarse) return Math.min(dpr, 1);
  return Math.min(dpr, 1.25);
}

type TileSnap = {
  key: string;
  x: number;
  y: number;
  layer: number;
  solid: boolean;
  fallingAt: number | null;
};

type TileSlot = {
  key: string;
  index: number;
  baseColor: THREE.Color;
  layer: number;
  x: number;
  z: number;
  solid: boolean;
  fallingAt: number | null;
  warnSeen: boolean;
  occupied: boolean;
  /** Last written matrix dirty flag — idle tiles skip per-frame writes */
  dirty: boolean;
};

type FallSlot = {
  active: boolean;
  color: THREE.Color;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  life: number;
  maxLife: number;
};

type Particle = {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  scale: number;
  color: THREE.Color;
};

type PlayerInterp = {
  id: string;
  figure: StickFigure;
  target: THREE.Vector3;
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

  private tiles = new Map<string, TileSlot>();
  private freeTileSlots: number[] = [];
  private tileCount = 0;
  private tileMesh: THREE.InstancedMesh;
  private tileMat: THREE.MeshLambertMaterial;
  private outlineMesh: THREE.InstancedMesh;
  private outlineMat: THREE.MeshBasicMaterial;

  private fallSlots: FallSlot[] = [];
  private fallMesh: THREE.InstancedMesh;
  private fallMat: THREE.MeshBasicMaterial;

  private particles: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;
  private particleMat: THREE.MeshBasicMaterial;

  private players = new Map<string, PlayerInterp>();
  private playerRoot = new THREE.Group();
  private sky: ReturnType<typeof buildSkyKingdom>;
  private railRoot = new THREE.Group();
  private clock = new THREE.Clock();
  private timeAcc = 0;
  private localIds = new Set<string>();
  private lastFalling = new Set<string>();
  private knownSolid = new Set<string>();
  private lastPlayerLayer = new Map<string, number>();
  private lastAlive = new Map<string, boolean>();
  private elapsedMs = 0;
  fallDelayMs = HEX_FALL_DELAY_MS;
  private layerCount = HEX_LAYER_COUNT;
  private camTarget = new THREE.Vector3(0, 20, 0);
  private camPos = new THREE.Vector3(0, 140, 180);
  private overviewCamera = false;
  private disposed = false;
  private width = 960;
  private height = 600;

  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpWarm = new THREE.Color(0xff8c00);
  private tmpCyan = new THREE.Color(0x4de0ff);
  private tmpWhite = new THREE.Color(0xfff6d0);
  private hideMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private warnFrame = 0;
  private railMats: THREE.Material[] = [];
  private railGeos: THREE.BufferGeometry[] = [];

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = width;
    this.height = height;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(pixelRatioCap());
    this.renderer.setSize(width, height, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = false;
    this.renderer.info.autoReset = true;

    this.camera = new THREE.PerspectiveCamera(FOLLOW_FOV, width / height, 2, 2400);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);

    this.sky = buildSkyKingdom(this.scene);

    // —— Instanced plastic hex tiles (1 draw call) ——
    this.tileMat = new THREE.MeshLambertMaterial({
      color: 0xffffff,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    this.tileMesh = new THREE.InstancedMesh(getHexGeometry(), this.tileMat, MAX_TILES);
    this.tileMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.tileMesh.frustumCulled = false;
    this.tileMesh.castShadow = false;
    this.tileMesh.receiveShadow = false;
    this.tileMesh.count = 0;
    for (let i = 0; i < MAX_TILES; i++) {
      this.tileMesh.setMatrixAt(i, this.hideMatrix);
      this.tileMesh.setColorAt(i, this.tmpColor.setHex(0x2f7bff));
    }
    if (this.tileMesh.instanceColor) this.tileMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.tileMesh);

    // —— Black hex border lines (instanced edge ring, 1 draw) ——
    this.outlineMat = new THREE.MeshBasicMaterial({
      color: 0x0a0a0a,
      depthWrite: true,
    });
    this.outlineMesh = new THREE.InstancedMesh(getHexOutlineGeometry(), this.outlineMat, MAX_TILES);
    this.outlineMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.outlineMesh.frustumCulled = false;
    this.outlineMesh.castShadow = false;
    this.outlineMesh.receiveShadow = false;
    this.outlineMesh.count = 0;
    this.outlineMesh.renderOrder = 2;
    for (let i = 0; i < MAX_TILES; i++) {
      this.outlineMesh.setMatrixAt(i, this.hideMatrix);
    }
    this.scene.add(this.outlineMesh);

    // —— Falling debris pool (1 draw call) ——
    this.fallMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    this.fallMesh = new THREE.InstancedMesh(getHexGeometry(), this.fallMat, MAX_FALLING);
    this.fallMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.fallMesh.frustumCulled = false;
    this.fallMesh.count = MAX_FALLING;
    for (let i = 0; i < MAX_FALLING; i++) {
      this.fallMesh.setMatrixAt(i, this.hideMatrix);
      this.fallMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
      this.fallSlots.push({
        active: false,
        color: new THREE.Color(),
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        spinX: 0,
        spinY: 0,
        spinZ: 0,
        life: 0,
        maxLife: 0.85,
      });
    }
    if (this.fallMesh.instanceColor) this.fallMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.scene.add(this.fallMesh);

    // —— Tiny particle pool (1 draw call) ——
    this.particleMat = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const pGeo = new THREE.SphereGeometry(2.2, 4, 3);
    this.particleMesh = new THREE.InstancedMesh(pGeo, this.particleMat, MAX_PARTICLES);
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = MAX_PARTICLES;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.particleMesh.setMatrixAt(i, this.hideMatrix);
      this.particleMesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
      this.particles.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        scale: 1,
        color: new THREE.Color(),
      });
    }
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.scene.add(this.particleMesh);

    this.playerRoot.name = 'players';
    this.playerRoot.renderOrder = 10;
    this.scene.add(this.playerRoot);
    this.scene.add(this.railRoot);
    this.buildRails();
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatioCap());
    this.renderer.setSize(width, height, false);
  }

  setLocalPlayers(ids: string[]) {
    this.localIds = new Set(ids);
  }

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
    let matrixDirty = false;
    let colorDirty = false;

    for (const t of tiles) {
      liveKeys.add(t.key);
      let slot = this.tiles.get(t.key);
      if (!slot) {
        slot = this.allocTile(t);
        this.tiles.set(t.key, slot);
        matrixDirty = true;
        colorDirty = true;
      }

      const wasSolid = slot.solid;
      slot.solid = t.solid;
      slot.fallingAt = t.fallingAt;
      slot.x = t.x;
      slot.z = t.y;
      slot.layer = t.layer;

      if (t.solid) this.knownSolid.add(t.key);

      if (t.fallingAt && !slot.warnSeen) {
        slot.warnSeen = true;
        if (!this.lastFalling.has(t.key)) {
          this.lastFalling.add(t.key);
          this.burst(t.x, t.y, t.layer, 0xffd200, 3);
          Sfx.tileActivate();
        }
        slot.dirty = true;
      }

      if (!t.solid && (this.lastFalling.has(t.key) || this.knownSolid.has(t.key))) {
        this.spawnFalling(slot);
        this.burst(t.x, t.y, t.layer, slot.baseColor.getHex(), 5);
        this.burst(t.x, t.y, t.layer, 0xff8c00, 3);
        this.lastFalling.delete(t.key);
        this.knownSolid.delete(t.key);
        Sfx.tileFall();
        this.writeTileHidden(slot);
        matrixDirty = true;
        slot.dirty = false;
      } else if (t.solid && !wasSolid) {
        this.writeTileRest(slot);
        matrixDirty = true;
        colorDirty = true;
        slot.dirty = false;
      }
    }

    for (const slot of this.tiles.values()) slot.occupied = false;

    for (const [key, slot] of this.tiles) {
      if (!liveKeys.has(key)) {
        this.writeTileHidden(slot);
        this.freeTileSlots.push(slot.index);
        this.tiles.delete(key);
        matrixDirty = true;
      }
    }

    // Occupancy — nearest solid tile on same layer
    for (const p of state.players) {
      if (!p.alive) continue;
      const layer = p.layer ?? 0;
      let best: TileSlot | null = null;
      let bestD = 28;
      for (const slot of this.tiles.values()) {
        if (!slot.solid || slot.layer !== layer) continue;
        const d = Math.hypot(slot.x - p.x, slot.z - p.y);
        if (d < bestD) {
          bestD = d;
          best = slot;
        }
      }
      if (best) {
        if (!best.occupied) {
          best.occupied = true;
          best.dirty = true;
        }
      }
    }

    const seen = new Set<string>();
    for (const p of state.players) {
      seen.add(p.id);
      let ip = this.players.get(p.id);
      const layer = p.layer ?? 0;
      const world = simToWorld(p.x, p.y, layer);
      world.y += PLAYER_Y_LIFT;

      if (!ip) {
        const fig = new StickFigure(p.color, p.displayName);
        fig.snapTo(world);
        this.playerRoot.add(fig.group);
        ip = {
          id: p.id,
          figure: fig,
          target: world.clone(),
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

      ip.target.copy(world);
      ip.vx = p.vx;
      ip.vy = p.vy;
      ip.alive = p.alive;
      ip.figure.setLocalHighlight(this.localIds.has(p.id));

      const prevLayer = this.lastPlayerLayer.get(p.id) ?? layer;
      if (layer > prevLayer) {
        ip.figure.setPose('fall');
        this.burst(p.x, p.y, prevLayer, 0xffffff, 3);
        Sfx.layerFall();
        // land squash after brief fall pose
        ip.figure.landSquash();
        this.burst(p.x, p.y, layer, 0xffe86a, 5);
        Sfx.land();
      }
      ip.layer = layer;
      this.lastPlayerLayer.set(p.id, layer);

      if (this.lastAlive.get(p.id) && !p.alive) {
        ip.figure.setPose('elim');
        this.burst(p.x, p.y, layer, 0xff3b3b, 8);
        // Elim SFX / toast owned by PlayPage MatchOverlay
      }
      this.lastAlive.set(p.id, p.alive);
    }

    for (const [id, ip] of this.players) {
      if (!seen.has(id)) {
        ip.figure.dispose();
        this.players.delete(id);
      }
    }

    if (matrixDirty) {
      this.tileMesh.instanceMatrix.needsUpdate = true;
      this.outlineMesh.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty && this.tileMesh.instanceColor) {
      this.tileMesh.instanceColor.needsUpdate = true;
    }
    const count = Math.max(this.tileCount, 1);
    this.tileMesh.count = count;
    this.outlineMesh.count = count;
  }

  tick = () => {
    if (this.disposed) return;
    const dt = Math.min(0.05, this.clock.getDelta());
    this.timeAcc += dt;
    this.elapsedMs += dt * 1000;
    this.warnFrame++;

    this.sky.update(this.timeAcc, dt);
    this.updateTilesVisual(dt);
    this.updateFalling(dt);
    this.updateParticles(dt);
    this.updatePlayers(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);
  };

  dispose() {
    this.disposed = true;
    this.tiles.clear();
    for (const ip of this.players.values()) ip.figure.dispose();
    this.players.clear();

    this.tileMat.dispose();
    this.outlineMat.dispose();
    this.fallMat.dispose();
    this.particleMat.dispose();
    this.particleMesh.geometry.dispose();
    this.scene.remove(this.tileMesh, this.outlineMesh, this.fallMesh, this.particleMesh);
    // Shared hex geo disposed via disposeSharedGeometry — don't dispose twice on fallMesh

    for (const m of this.railMats) m.dispose();
    for (const g of this.railGeos) g.dispose();
    this.railRoot.clear();
    this.sky.dispose();
    disposeSharedGeometry();
    this.renderer.dispose();
  }

  // ─── Tiles ───────────────────────────────────────────────────────────

  private allocTile(t: TileSnap): TileSlot {
    let index: number;
    if (this.freeTileSlots.length) {
      index = this.freeTileSlots.pop()!;
    } else {
      index = this.tileCount++;
      if (index >= MAX_TILES) {
        console.warn('[HexFall] tile instance cap hit');
        index = MAX_TILES - 1;
      }
    }
    const base = new THREE.Color(tilePaletteColor(t.layer));
    const slot: TileSlot = {
      key: t.key,
      index,
      baseColor: base,
      layer: t.layer,
      x: t.x,
      z: t.y,
      solid: t.solid,
      fallingAt: t.fallingAt,
      warnSeen: !!t.fallingAt,
      occupied: false,
      dirty: true,
    };
    if (t.solid) this.writeTileRest(slot);
    else this.writeTileHidden(slot);
    const count = Math.max(this.tileCount, index + 1);
    this.tileMesh.count = count;
    this.outlineMesh.count = count;
    return slot;
  }

  private writeTileRest(slot: TileSlot) {
    const y = -slot.layer * LAYER_GAP;
    this.dummy.position.set(slot.x, y, slot.z);
    this.dummy.rotation.set(0, 0, 0);
    this.dummy.scale.set(1, 1, 1);
    this.dummy.updateMatrix();
    this.tileMesh.setMatrixAt(slot.index, this.dummy.matrix);
    this.tileMesh.setColorAt(slot.index, slot.baseColor);
    this.writeOutlineFromDummy(slot.index);
  }

  private writeOutlineFromDummy(index: number) {
    // Match tile pose; slight XZ inflate so black borders sit on seams
    this.dummy.scale.x *= TILE_OUTLINE_SCALE;
    this.dummy.scale.z *= TILE_OUTLINE_SCALE;
    this.dummy.updateMatrix();
    this.outlineMesh.setMatrixAt(index, this.dummy.matrix);
    this.dummy.scale.x /= TILE_OUTLINE_SCALE;
    this.dummy.scale.z /= TILE_OUTLINE_SCALE;
  }

  private writeTileHidden(slot: TileSlot) {
    this.tileMesh.setMatrixAt(slot.index, this.hideMatrix);
    this.outlineMesh.setMatrixAt(slot.index, this.hideMatrix);
  }

  /**
   * Hot path: only touch warning / occupied tiles.
   * Idle solid tiles keep their resting matrix + base color (zero per-frame cost).
   * Warn updates throttled to ~30fps unless urgency is high.
   */
  private updateTilesVisual(_dt: number) {
    const t = this.timeAcc;
    let matrixDirty = false;
    let colorDirty = false;
    const throttleOk = this.warnFrame % 2 === 0;

    for (const slot of this.tiles.values()) {
      if (!slot.solid) continue;
      const progress = warnProgress(this.elapsedMs, slot.fallingAt, this.fallDelayMs);

      if (progress <= 0 && !slot.occupied) {
        if (slot.dirty) {
          this.writeTileRest(slot);
          matrixDirty = true;
          colorDirty = true;
          slot.dirty = false;
        }
        continue;
      }

      // Occupied-only highlight: cheap color tint, no matrix wobble
      if (progress <= 0 && slot.occupied) {
        this.tmpColor.copy(slot.baseColor).lerp(this.tmpCyan, 0.38);
        this.tileMesh.setColorAt(slot.index, this.tmpColor);
        colorDirty = true;
        slot.dirty = true; // reset when vacated
        continue;
      }

      // Warning tiles — crack / flash / shake ramp; throttle mild warn
      const w = warnVisual(progress);
      if (!throttleOk && w.urgency < 0.35) continue;

      // Crack SFX once when urgency crosses mid threshold
      if (w.urgency > 0.45 && w.urgency < 0.55 && throttleOk && (slot.index + this.warnFrame) % 11 === 0) {
        Sfx.tileCrack();
      }

      this.tmpColor.copy(slot.baseColor);
      this.tmpColor.lerp(this.tmpWarm, w.soft * 0.35 + w.urgency * 0.72);
      if (w.urgency > 0.55) {
        const pulse = 0.5 + Math.sin(t * (16 + w.urgency * 12)) * 0.5;
        this.tmpColor.lerp(this.tmpWhite, pulse * w.urgency * 0.35);
      }
      // Crack-tint flicker (readable even with many players)
      if (w.urgency > 0.3) {
        const crack = Math.sin(t * 28 + slot.x * 0.1) > 0.35 ? 0.22 : 0;
        this.tmpColor.lerp(this.tmpWhite, crack * w.urgency);
      }
      if (slot.occupied) this.tmpColor.lerp(this.tmpCyan, 0.2);
      this.tileMesh.setColorAt(slot.index, this.tmpColor);
      colorDirty = true;

      // Satisfying fade feel via sink + squash + crack wobble (no material opacity)
      const sink = w.soft * 2.5 + w.urgency * 7;
      const wob = Math.sin(t * 22 + slot.x * 0.04) * w.wobble * 0.35;
      const crackShake = w.urgency > 0.35 ? Math.sin(t * 40 + slot.z) * w.urgency * 1.4 : 0;
      const pop = 1 + Math.sin(t * 20) * w.pulse * 0.05;
      const squashY = 1 - w.urgency * 0.22 - w.soft * 0.06;
      this.dummy.position.set(
        slot.x + crackShake,
        -slot.layer * LAYER_GAP + wob - sink,
        slot.z + crackShake * 0.6
      );
      this.dummy.rotation.set(
        Math.sin(t * 17) * w.urgency * 0.12,
        0,
        Math.cos(t * 15) * w.urgency * 0.12
      );
      this.dummy.scale.set(pop * (1 - w.urgency * 0.08), squashY, pop * (1 - w.urgency * 0.08));
      this.dummy.updateMatrix();
      this.tileMesh.setMatrixAt(slot.index, this.dummy.matrix);
      this.writeOutlineFromDummy(slot.index);
      matrixDirty = true;
      slot.dirty = true;

      // Tiny debris sparks near collapse
      if (w.urgency > 0.7 && throttleOk && Math.random() < 0.08) {
        this.burst(slot.x, slot.z, slot.layer, 0xff8c00, 1);
      }
    }

    if (matrixDirty) {
      this.tileMesh.instanceMatrix.needsUpdate = true;
      this.outlineMesh.instanceMatrix.needsUpdate = true;
    }
    if (colorDirty && this.tileMesh.instanceColor) {
      this.tileMesh.instanceColor.needsUpdate = true;
    }
  }

  // ─── Falling debris ──────────────────────────────────────────────────

  private spawnFalling(slot: TileSlot) {
    let idx = -1;
    for (let i = 0; i < this.fallSlots.length; i++) {
      if (!this.fallSlots[i].active) {
        idx = i;
        break;
      }
    }
    if (idx < 0) {
      // Steal oldest
      idx = 0;
      let oldest = this.fallSlots[0].life;
      for (let i = 1; i < this.fallSlots.length; i++) {
        if (this.fallSlots[i].life < oldest) {
          oldest = this.fallSlots[i].life;
          idx = i;
        }
      }
    }
    const f = this.fallSlots[idx];
    f.active = true;
    f.color.copy(slot.baseColor);
    f.x = slot.x;
    f.y = -slot.layer * LAYER_GAP;
    f.z = slot.z;
    f.vx = (Math.random() - 0.5) * 50;
    f.vy = -40 - Math.random() * 35;
    f.vz = (Math.random() - 0.5) * 50;
    f.rx = 0;
    f.ry = 0;
    f.rz = 0;
    f.spinX = (Math.random() - 0.5) * 5;
    f.spinY = (Math.random() - 0.5) * 4;
    f.spinZ = (Math.random() - 0.5) * 5;
    f.life = 0.85;
    f.maxLife = 0.85;
    this.fallMesh.setColorAt(idx, f.color);
    if (this.fallMesh.instanceColor) this.fallMesh.instanceColor.needsUpdate = true;
  }

  private updateFalling(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.fallSlots.length; i++) {
      const f = this.fallSlots[i];
      if (!f.active) continue;
      f.life -= dt;
      f.vy -= 240 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      f.z += f.vz * dt;
      f.rx += f.spinX * dt;
      f.ry += f.spinY * dt;
      f.rz += f.spinZ * dt;
      const a = Math.max(0, f.life / f.maxLife);
      const s = 0.65 + a * 0.35;
      if (f.life <= 0) {
        f.active = false;
        this.fallMesh.setMatrixAt(i, this.hideMatrix);
      } else {
        this.dummy.position.set(f.x, f.y, f.z);
        this.dummy.rotation.set(f.rx, f.ry, f.rz);
        this.dummy.scale.setScalar(s);
        this.dummy.updateMatrix();
        this.fallMesh.setMatrixAt(i, this.dummy.matrix);
        // Approximate fade via darkening (shared material opacity stays fixed)
        this.tmpColor.copy(f.color).multiplyScalar(0.4 + a * 0.6);
        this.fallMesh.setColorAt(i, this.tmpColor);
      }
      dirty = true;
    }
    if (dirty) {
      this.fallMesh.instanceMatrix.needsUpdate = true;
      if (this.fallMesh.instanceColor) this.fallMesh.instanceColor.needsUpdate = true;
    }
  }

  // ─── Particles ───────────────────────────────────────────────────────

  private spawnWorldDust(x: number, y: number, z: number) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * 6;
      p.y = y + 2;
      p.z = z + (Math.random() - 0.5) * 6;
      p.vx = (Math.random() - 0.5) * 20;
      p.vy = 8 + Math.random() * 18;
      p.vz = (Math.random() - 0.5) * 20;
      p.life = 0.22;
      p.scale = 0.45;
      p.color.setHex(0xffffff);
      this.particleMesh.setColorAt(i, p.color);
      if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
      break;
    }
  }

  private burst(x: number, z: number, layer: number, color: number, count: number) {
    const origin = simToWorld(x, z, layer);
    origin.y += 5;
    let spawned = 0;
    const want = Math.min(count, 5);
    for (let i = 0; i < this.particles.length && spawned < want; i++) {
      const p = this.particles[i];
      if (p.active) continue;
      p.active = true;
      p.x = origin.x;
      p.y = origin.y;
      p.z = origin.z;
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 55;
      p.vx = Math.cos(a) * sp;
      p.vy = 30 + Math.random() * 50;
      p.vz = Math.sin(a) * sp;
      p.life = 0.28 + Math.random() * 0.18;
      p.scale = 0.5 + Math.random() * 0.7;
      p.color.setHex(color);
      this.particleMesh.setColorAt(i, p.color);
      spawned++;
    }
    if (spawned && this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }
  }

  private updateParticles(dt: number) {
    let dirty = false;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      p.vy -= 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.life <= 0) {
        p.active = false;
        this.particleMesh.setMatrixAt(i, this.hideMatrix);
      } else {
        const s = p.scale * Math.max(0.15, p.life * 3);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(s);
        this.dummy.updateMatrix();
        this.particleMesh.setMatrixAt(i, this.dummy.matrix);
      }
      dirty = true;
    }
    if (dirty) this.particleMesh.instanceMatrix.needsUpdate = true;
  }

  // ─── Players / camera ────────────────────────────────────────────────

  private updatePlayers(dt: number) {
    retainHeldKeys();
    const held = getHeldKeys();
    for (const ip of this.players.values()) {
      ip.renderLayer += (ip.layer - ip.renderLayer) * Math.min(1, dt * 8);
      const y = -ip.renderLayer * LAYER_GAP + PLAYER_Y_LIFT;
      // Local: predict from held keys between 20Hz ticks (sim x→world x, sim y→world z)
      if (ip.alive && this.localIds.has(ip.id)) {
        const { dx, dy } = moveDirFromHeld(ip.id, held);
        if (dx || dy) {
          ip.target.x += dx * HEX_MOVE_SPEED * dt;
          ip.target.z += dy * HEX_MOVE_SPEED * dt;
          ip.vx = dx * HEX_MOVE_SPEED;
          ip.vy = dy * HEX_MOVE_SPEED;
        }
      }
      const target = ip.target;
      target.y = y;
      const speed = Math.hypot(ip.vx, ip.vy);
      if (ip.alive && speed > 55 && this.localIds.has(ip.id) && Math.random() < dt * 3.2) {
        Sfx.footstep();
        this.spawnWorldDust(ip.target.x, ip.target.y, ip.target.z);
      }
      ip.figure.update(dt, target, ip.vx, ip.vy, speed, ip.alive);
    }
  }

  private updateCamera(dt: number) {
    if (this.overviewCamera) this.updateOverviewCamera(dt);
    else this.updateFollowCamera(dt);

    // Stable camera — no random shake (was a major "laggy / jitter" source)
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camTarget);
  }

  private updateOverviewCamera(dt: number) {
    const focus = new THREE.Vector3();
    let n = 0;
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      focus.add(ip.figure.group.position);
      n++;
    }
    // Aim at mid-stack so all 4 layers stay readable
    const desiredTarget = new THREE.Vector3(
      0,
      -this.layerCount * LAYER_GAP * OVERVIEW_LOOK_Y_FACTOR,
      0
    );
    if (n > 0) {
      focus.multiplyScalar(1 / n);
      desiredTarget.x = focus.x * 0.18;
      desiredTarget.z = focus.z * 0.18;
    }
    this.camTarget.lerp(desiredTarget, 1 - Math.exp(-2.8 * dt));

    const extent = HEX_SIZE * Math.sqrt(3) * Math.max(HEX_RADIUS, 4);
    const stack = this.layerCount * LAYER_GAP;
    const desiredPos = new THREE.Vector3(
      this.camTarget.x + extent * 0.05,
      extent * OVERVIEW_HEIGHT_SCALE + stack * 0.7,
      this.camTarget.z + extent * OVERVIEW_DIST_SCALE + stack * 0.2
    );
    this.camPos.lerp(desiredPos, 1 - Math.exp(-2.2 * dt));
  }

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
    desiredTarget.y += 12;
    this.camTarget.lerp(desiredTarget, 1 - Math.exp(-3.2 * dt));

    const desiredPos = new THREE.Vector3(
      this.camTarget.x,
      this.camTarget.y + FOLLOW_HEIGHT,
      this.camTarget.z + FOLLOW_DIST
    );
    this.camPos.lerp(desiredPos, 1 - Math.exp(-2.0 * dt));
  }

  private buildRails() {
    const radius = HEX_SIZE * Math.sqrt(3) * (HEX_RADIUS + 0.55);
    const barMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const postMat = new THREE.MeshLambertMaterial({
      color: 0x6b3ab5,
      emissive: 0x2a1050,
      emissiveIntensity: 0.2,
    });
    this.railMats = [barMat, postMat];

    const segs = 14;
    const barGeo = new THREE.BoxGeometry(1, 3.4, 3.4);
    const postGeo = new THREE.CylinderGeometry(1.4, 1.4, 13, 5);
    this.railGeos = [barGeo, postGeo];
    const barInst = new THREE.InstancedMesh(barGeo, barMat, segs);
    const postInst = new THREE.InstancedMesh(postGeo, postMat, segs);
    const cYellow = new THREE.Color(0xffd200);
    const cPurple = new THREE.Color(0x6b3ab5);
    const cBlue = new THREE.Color(0x3dbfff);

    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const mid = (a0 + a1) / 2;
      const len = radius * Math.sin(Math.PI / segs) * 2;

      this.dummy.position.set(Math.cos(mid) * radius, 5.5, Math.sin(mid) * radius);
      this.dummy.rotation.set(0, -mid + Math.PI / 2, 0);
      this.dummy.scale.set(len * 0.96, 1, 1);
      this.dummy.updateMatrix();
      barInst.setMatrixAt(i, this.dummy.matrix);
      barInst.setColorAt(i, i % 3 === 0 ? cYellow : i % 3 === 1 ? cPurple : cBlue);

      this.dummy.position.set(Math.cos(a0) * radius, 2.2, Math.sin(a0) * radius);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      postInst.setMatrixAt(i, this.dummy.matrix);
    }

    barInst.instanceMatrix.needsUpdate = true;
    if (barInst.instanceColor) barInst.instanceColor.needsUpdate = true;
    postInst.instanceMatrix.needsUpdate = true;
    barInst.castShadow = false;
    postInst.castShadow = false;
    this.railRoot.add(barInst, postInst);

    // Simple rear arch + crown (mockup landmark, few meshes)
    const archMat = new THREE.MeshLambertMaterial({
      color: 0x6b3ab5,
      emissive: 0x2a1055,
      emissiveIntensity: 0.25,
    });
    this.railMats.push(archMat);
    const postGeoA = new THREE.BoxGeometry(18, 55, 14);
    const lintelGeo = new THREE.BoxGeometry(110, 16, 16);
    const crownGeo = new THREE.ConeGeometry(10, 14, 5);
    this.railGeos.push(postGeoA, lintelGeo, crownGeo);
    const archY = 8;
    const left = new THREE.Mesh(postGeoA, archMat);
    left.position.set(-42, archY + 10, -radius * 0.92);
    const right = new THREE.Mesh(postGeoA, archMat);
    right.position.set(42, archY + 10, -radius * 0.92);
    const lintel = new THREE.Mesh(lintelGeo, archMat);
    lintel.position.set(0, archY + 42, -radius * 0.92);
    this.railRoot.add(left, right, lintel);

    const crownMat = new THREE.MeshBasicMaterial({ color: 0xffd200 });
    this.railMats.push(crownMat);
    const crown = new THREE.Mesh(crownGeo, crownMat);
    crown.position.set(0, archY + 58, -radius * 0.92);
    this.railRoot.add(crown);
  }
}
