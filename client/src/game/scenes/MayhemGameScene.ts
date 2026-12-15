import Phaser from 'phaser';
import {
  BODY_SWAP_PLAYER_RADIUS,
  BODY_SWAP_SPEED,
  HEX_LAYER_COUNT,
  HEX_RADIUS,
  KOTH_MAX_SPEED,
  PE_BODY_RADIUS,
  PE_CELL,
  PE_GUARD_SPEED,
  PE_PRISONER_SPEED,
  canMoveTo,
  clampToArena,
  resolveBoardCollisions,
  type GameStateSnapshot,
} from '@mayhem/shared';
import {
  HexFallWorld,
  type FallingHexAnim,
} from '../render/HexFallWorld';
import { Sfx } from '../sfx';
import { BodySwapWorld } from '../render/BodySwapWorld';
import { PrisonEscapeWorld } from '../render/PrisonEscapeWorld';
import { BumperWorld } from '../render/BumperWorld';
import { KingOfTheHillWorld } from '../render/KingOfTheHillWorld';
import { getHeldKeys, retainHeldKeys, syncHeldFromPhaser } from '../../hooks/heldKeys';
import { moveDirFromHeld } from '../../hooks/useKeyboardInput';

type Vec = { x: number; y: number };

type InterpPlayer = {
  id: string;
  displayName: string;
  color: string;
  role?: string;
  score: number;
  cooldown?: number;
  alive: boolean;
  target: Vec;
  render: Vec;
  prev: Vec;
  squash: number;
  hitFlash: number;
  trail: Vec[];
  layer: number;
  /** Visual layer for smooth drop between rungs. */
  renderLayer: number;
  hp: number;
  maxHp: number;
  angle: number;
  trueColor?: string;
  fireBuff?: number;
};

/**
 * Arcade-juiced Phaser renderer for all four mini-games.
 * Smooth position interpolation, squash/stretch stickmen, particles, subtle shake.
 */
export class MayhemGameScene extends Phaser.Scene {
  private state: GameStateSnapshot | null = null;
  private localIds = new Set<string>();
  private bg!: Phaser.GameObjects.Graphics;
  private graphics!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private overlay!: Phaser.GameObjects.Graphics;
  private labels = new Map<string, Phaser.GameObjects.Text>();
  private hud!: Phaser.GameObjects.Text;
  private players = new Map<string, InterpPlayer>();
  private particles: Array<{
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    max: number;
    color: number;
    size: number;
  }> = [];
  private shake = 0;
  private lastGameId = '';
  private lastAlive = new Map<string, boolean>();
  private lastFalling = new Set<string>();
  private lastScores = new Map<string, number>();
  private timeAcc = 0;
  private bgDecor: Array<{ x: number; y: number; r: number; c: number; a: number }> = [];
  /** Visual-only falling hex debris after a tile collapses. */
  private fallingAnims: FallingHexAnim[] = [];
  private knownSolid = new Set<string>();
  private lastPlayerLayer = new Map<string, number>();
  private lastShufflesDone = 0;
  private lastHp = new Map<string, number>();
  private lastCooldown = new Map<string, number>();
  private shuffleBanner = 0;
  private bodySwapWorld = new BodySwapWorld();
  private bumperWorld = new BumperWorld();
  private prisonEscapeWorld = new PrisonEscapeWorld();
  private kothWorld = new KingOfTheHillWorld();
  private swapPaired = new Set<string>();
  private lastImpactTick = -1;
  private lastPeEventTick = -1;
  private lastKothFallTick = -1;
  private lastKothScoreTick = -1;
  /** Phaser Key objects for dual-source hold (isDown each frame). */
  private phaserKeyByCode = new Map<string, Phaser.Input.Keyboard.Key>();

  constructor() {
    super('MayhemGame');
  }

  create() {
    retainHeldKeys();
    this.bg = this.add.graphics().setDepth(0);
    this.graphics = this.add.graphics().setDepth(2);
    this.fx = this.add.graphics().setDepth(8);
    this.overlay = this.add.graphics().setDepth(6);
    this.hud = this.add
      .text(14, 12, '', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '20px',
        color: '#ffffff',
        stroke: '#111111',
        strokeThickness: 5,
        fontStyle: 'bold',
      })
      .setDepth(30);
    this.cameras.main.setBackgroundColor('#5EC8FF');
    this.rebuildDecor();
    this.bindPhaserKeys();
  }

  private bindPhaserKeys() {
    const kb = this.input.keyboard;
    if (!kb) return;
    const codes: Array<[string, number]> = [
      ['KeyW', Phaser.Input.Keyboard.KeyCodes.W],
      ['KeyA', Phaser.Input.Keyboard.KeyCodes.A],
      ['KeyS', Phaser.Input.Keyboard.KeyCodes.S],
      ['KeyD', Phaser.Input.Keyboard.KeyCodes.D],
      ['KeyE', Phaser.Input.Keyboard.KeyCodes.E],
      ['KeyF', Phaser.Input.Keyboard.KeyCodes.F],
      ['KeyI', Phaser.Input.Keyboard.KeyCodes.I],
      ['KeyJ', Phaser.Input.Keyboard.KeyCodes.J],
      ['KeyK', Phaser.Input.Keyboard.KeyCodes.K],
      ['KeyL', Phaser.Input.Keyboard.KeyCodes.L],
      ['KeyU', Phaser.Input.Keyboard.KeyCodes.U],
      ['KeyO', Phaser.Input.Keyboard.KeyCodes.O],
      ['ArrowUp', Phaser.Input.Keyboard.KeyCodes.UP],
      ['ArrowDown', Phaser.Input.Keyboard.KeyCodes.DOWN],
      ['ArrowLeft', Phaser.Input.Keyboard.KeyCodes.LEFT],
      ['ArrowRight', Phaser.Input.Keyboard.KeyCodes.RIGHT],
      ['Enter', Phaser.Input.Keyboard.KeyCodes.ENTER],
      ['Space', Phaser.Input.Keyboard.KeyCodes.SPACE],
      ['ShiftLeft', Phaser.Input.Keyboard.KeyCodes.SHIFT],
      ['Numpad0', Phaser.Input.Keyboard.KeyCodes.NUMPAD_ZERO],
      ['Numpad1', Phaser.Input.Keyboard.KeyCodes.NUMPAD_ONE],
      ['Numpad4', Phaser.Input.Keyboard.KeyCodes.NUMPAD_FOUR],
      ['Numpad5', Phaser.Input.Keyboard.KeyCodes.NUMPAD_FIVE],
      ['Numpad6', Phaser.Input.Keyboard.KeyCodes.NUMPAD_SIX],
      ['Numpad8', Phaser.Input.Keyboard.KeyCodes.NUMPAD_EIGHT],
    ];
    for (const [code, keyCode] of codes) {
      this.phaserKeyByCode.set(code, kb.addKey(keyCode, false));
    }
  }

  private syncPhaserHeld() {
    if (this.phaserKeyByCode.size === 0) this.bindPhaserKeys();
    syncHeldFromPhaser((code) => this.phaserKeyByCode.get(code)?.isDown === true);
  }

  /**
   * Predict local render from held keys every frame.
   * Authority soft-corrects residual error only — never replaces this for continuous hold.
   */
  private predictLocal(ip: InterpPlayer, dt: number) {
    if (!this.state || this.state.phase !== 'playing' || !ip.alive) return;
    if (!this.localIds.has(ip.id)) return;
    retainHeldKeys();
    const held = getHeldKeys();
    const { dx, dy } = moveDirFromHeld(ip.id, held);
    if (!dx && !dy) return;
    const speed = this.localMoveSpeed(ip);
    if (speed <= 0) return;
    const mx = dx * speed * dt;
    const my = dy * speed * dt;
    if (this.state.gameId === 'prison_escape') {
      const grid = (this.state.entities.grid as number[][]) || [];
      if (grid.length) {
        this.predictPeSlide(ip, grid, mx, my);
        return;
      }
    }
    if (this.state.gameId === 'body_swap') {
      ip.render.x += mx;
      ip.render.y += my;
      const cleared = resolveBoardCollisions(ip.render.x, ip.render.y, BODY_SWAP_PLAYER_RADIUS);
      const c = clampToArena(cleared.x, cleared.y, BODY_SWAP_PLAYER_RADIUS);
      ip.render.x = c.x;
      ip.render.y = c.y;
      return;
    }
    ip.render.x += mx;
    ip.render.y += my;
  }

  /** Axis-independent PE slide — blocked axis must not cancel the free axis. */
  private predictPeSlide(ip: InterpPlayer, grid: number[][], mx: number, my: number) {
    const r = PE_BODY_RADIUS;
    if (canMoveTo(grid, ip.render.x + mx, ip.render.y + my, r)) {
      ip.render.x += mx;
      ip.render.y += my;
      return;
    }
    // Free-axis slide (mirrors PrisonEscapeEngine.trySlideStep)
    if (mx !== 0 && canMoveTo(grid, ip.render.x + mx, ip.render.y, r)) {
      ip.render.x += mx;
    }
    if (my !== 0 && canMoveTo(grid, ip.render.x, ip.render.y + my, r)) {
      ip.render.y += my;
    }
  }

  private localMoveSpeed(ip: InterpPlayer): number {
    const gid = this.state?.gameId;
    if (gid === 'body_swap') return BODY_SWAP_SPEED;
    if (gid === 'prison_escape') {
      return ip.role === 'guard' ? PE_GUARD_SPEED : PE_PRISONER_SPEED;
    }
    if (gid === 'king_of_the_hill') return KOTH_MAX_SPEED;
    // Bumper uses facing+throttle — don't translate-predict WASD as world axes
    return 0;
  }

  private rebuildDecor() {
    this.bgDecor = [];
    for (let i = 0; i < 18; i++) {
      this.bgDecor.push({
        x: Math.random(),
        y: Math.random() * 0.55,
        r: 8 + Math.random() * 22,
        c: [0xffffff, 0xffe86a, 0xc9a0ff, 0x7ad4ff][i % 4],
        a: 0.12 + Math.random() * 0.18,
      });
    }
  }

  applyState(state: GameStateSnapshot, localPlayerIds: string[]) {
    if (state.gameId !== this.lastGameId) {
      this.lastGameId = state.gameId;
      this.players.clear();
      this.particles = [];
      this.fallingAnims = [];
      this.knownSolid.clear();
      this.lastAlive.clear();
      this.lastFalling.clear();
      this.lastScores.clear();
      this.lastPlayerLayer.clear();
      this.lastHp.clear();
      this.lastCooldown.clear();
      this.lastShufflesDone = 0;
      this.shuffleBanner = 0;
      this.swapPaired.clear();
      this.bodySwapWorld.reset();
      this.bumperWorld.reset();
      this.prisonEscapeWorld.reset();
      this.kothWorld.reset();
      this.lastImpactTick = -1;
      this.lastPeEventTick = -1;
      this.lastKothFallTick = -1;
      this.lastKothScoreTick = -1;
      this.rebuildDecor();
      this.cameras.main.setBackgroundColor(this.skyFor(state.gameId));
    }

    this.state = state;
    this.localIds = new Set(localPlayerIds);

    if (state.gameId === 'body_swap') {
      const shufflesDone = (state.entities.shufflesDone as number) || 0;
      const flash = (state.entities.shuffleFlash as number) || 0;
      if (shufflesDone > this.lastShufflesDone) {
        this.shuffleBanner = Math.max(this.shuffleBanner, 1.6);
        this.shake = Math.max(this.shake, 0.16);
        Sfx.pop();
        this.bodySwapWorld.onShuffle(
          state.players.map((p) => ({
            id: p.id,
            displayName: p.displayName,
            color: p.color,
            trueColor: p.trueColor,
            alive: p.alive,
            render: { x: p.x, y: p.y },
            prev: { x: p.x, y: p.y },
            target: { x: p.x, y: p.y },
            squash: 1,
            hitFlash: 0,
            trail: [],
            hp: p.hp ?? 100,
            maxHp: p.maxHp ?? 100,
            angle: p.angle ?? 0,
            cooldown: p.cooldown,
            fireBuff: p.fireBuff ?? 0,
          }))
        );
        for (const p of state.players) {
          this.burst(p.x, p.y, Phaser.Display.Color.HexStringToColor(p.color).color, 18);
        }
      }
      this.lastShufflesDone = shufflesDone;
      if (flash > 0) this.shuffleBanner = Math.max(this.shuffleBanner, flash);
    }

    for (const p of state.players) {
      const layer = p.layer ?? 0;
      let ip = this.players.get(p.id);
      if (!ip) {
        ip = {
          id: p.id,
          displayName: p.displayName,
          color: p.color,
          role: p.role,
          score: p.score,
          cooldown: p.cooldown,
          alive: p.alive,
          target: { x: p.x, y: p.y },
          render: { x: p.x, y: p.y },
          prev: { x: p.x, y: p.y },
          squash: 1,
          hitFlash: 0,
          trail: [],
          layer,
          renderLayer: layer,
          hp: p.hp ?? 100,
          maxHp: p.maxHp ?? 100,
          angle: p.angle ?? 0,
          trueColor: p.trueColor,
          fireBuff: p.fireBuff ?? 0,
        };
        this.players.set(p.id, ip);
        this.lastPlayerLayer.set(p.id, layer);
        this.lastHp.set(p.id, ip.hp);
        this.lastCooldown.set(p.id, p.cooldown ?? 0);
      } else {
        const dx = p.x - ip.target.x;
        const dy = p.y - ip.target.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 2) {
          ip.squash = Math.min(1.18, 0.92 + dist * 0.004);
        }
        // bumper / koth impact juice (authoritative impacts also handled below)
        if (ip.alive && p.alive && dist > 36 && state.gameId === 'bumper_brawl') {
          ip.hitFlash = 0.22;
          this.shake = Math.max(this.shake, 0.12);
          this.burst(p.x, p.y, Phaser.Display.Color.HexStringToColor(p.color).color, 8);
          Sfx.bumperHit();
        }
        if (
          ip.alive &&
          p.alive &&
          dist > 28 &&
          state.gameId === 'king_of_the_hill' &&
          p.role !== 'respawning'
        ) {
          ip.hitFlash = 0.18;
          this.shake = Math.max(this.shake, 0.1);
          this.burst(p.x, p.y, Phaser.Display.Color.HexStringToColor(p.color).color, 6);
          Sfx.kothBump();
        }

        // Body Swap: detect authoritative teleport (cooldown jump + large move)
        if (state.gameId === 'body_swap' && p.alive) {
          const prevCd = this.lastCooldown.get(p.id) ?? 0;
          const nextCd = p.cooldown ?? 0;
          if (prevCd < 0.4 && nextCd > 4.2 && dist > 18 && !this.swapPaired.has(p.id)) {
            // Find partner — nearest player who also jumped / is near old pos of this one
            let partner: InterpPlayer | null = null;
            let best = Infinity;
            for (const other of this.players.values()) {
              if (other.id === p.id || !other.alive) continue;
              const toOld = Math.hypot(other.target.x - ip.target.x, other.target.y - ip.target.y);
              const fromNew = Math.hypot(other.target.x - p.x, other.target.y - p.y);
              // Partner should be near our old position OR also teleporting toward us
              const score = Math.min(toOld, fromNew);
              if (score < best) {
                best = score;
                partner = other;
              }
            }
            // Prefer partner whose new pos ≈ our old pos
            for (const op of state.players) {
              if (op.id === p.id || !op.alive) continue;
              const dOld = Math.hypot(op.x - ip.target.x, op.y - ip.target.y);
              if (dOld < best + 8) {
                partner = this.players.get(op.id) || partner;
                best = dOld;
              }
            }
            if (partner) {
              this.swapPaired.add(p.id);
              this.swapPaired.add(partner.id);
              const viewA = {
                id: p.id,
                displayName: p.displayName,
                color: p.color,
                alive: true,
                render: { x: ip.target.x, y: ip.target.y },
                prev: { x: ip.target.x, y: ip.target.y },
                target: { x: p.x, y: p.y },
                squash: 1.2,
                hitFlash: 0.2,
                trail: [],
                hp: p.hp ?? 100,
                maxHp: p.maxHp ?? 100,
                angle: p.angle ?? 0,
                cooldown: nextCd,
                fireBuff: p.fireBuff ?? 0,
              };
              const viewB = {
                id: partner.id,
                displayName: partner.displayName,
                color: partner.color,
                alive: true,
                render: { x: partner.target.x, y: partner.target.y },
                prev: { ...partner.target },
                target: { ...partner.target },
                squash: 1.2,
                hitFlash: 0.2,
                trail: [],
                hp: partner.hp,
                maxHp: partner.maxHp,
                angle: partner.angle,
                cooldown: partner.cooldown,
                fireBuff: partner.fireBuff,
              };
              this.bodySwapWorld.onSwap(viewA, viewB);
              ip.squash = 1.28;
              partner.squash = 1.28;
              this.shake = Math.max(this.shake, 0.14);
              Sfx.swapTeleport();
              Sfx.swapSuccess();
              setTimeout(() => Sfx.swapArrive(), 80);
              setTimeout(() => {
                this.swapPaired.delete(p.id);
                this.swapPaired.delete(partner!.id);
              }, 400);
            }
          }
          this.lastCooldown.set(p.id, nextCd);
        }

        ip.prev = { ...ip.target };
        ip.target = { x: p.x, y: p.y };
        // Large authority jumps (swap / respawn / capture): hard-snap local render
        // Keep threshold high so normal predict drift never snaps (stutter source).
        if (this.localIds.has(p.id)) {
          const jump = Math.hypot(ip.render.x - p.x, ip.render.y - p.y);
          if (jump > 96) {
            ip.render.x = p.x;
            ip.render.y = p.y;
          }
        }
        ip.displayName = p.displayName;
        // Outer color may shuffle — flash when painted look changes.
        if (state.gameId === 'body_swap' && ip.color !== p.color) {
          ip.hitFlash = 0.35;
          ip.squash = 1.22;
        }
        ip.color = p.color;
        ip.role = p.role;
        ip.cooldown = p.cooldown;
        ip.angle = p.angle ?? ip.angle;
        ip.trueColor = p.trueColor;
        ip.maxHp = p.maxHp ?? ip.maxHp;
        const prevFire = ip.fireBuff ?? 0;
        const nextFire = p.fireBuff ?? 0;
        if (state.gameId === 'body_swap' && prevFire <= 0 && nextFire > 0) {
          this.bodySwapWorld.onFirePickup(p.x, p.y);
          this.shake = Math.max(this.shake, 0.1);
          this.burst(p.x, p.y, 0xff8c00, 14);
          Sfx.collect();
        }
        ip.fireBuff = nextFire;
        const hp = p.hp ?? ip.hp;
        if (state.gameId === 'body_swap') {
          const prevHp = this.lastHp.get(p.id) ?? hp;
          if (hp < prevHp - 0.5 && p.alive) {
            ip.hitFlash = 0.28;
            this.shake = Math.max(this.shake, 0.06);
            this.bodySwapWorld.onHpLoss(p.x, p.y, prevHp - hp);
            this.burst(p.x, p.y, 0xff3b3b, 6);
            if (Math.random() < 0.35) Sfx.hit();
          }
          this.lastHp.set(p.id, hp);
        }
        ip.hp = hp;
        this.lastScores.set(p.id, p.score);
        ip.score = p.score;

        const prevLayer = this.lastPlayerLayer.get(p.id) ?? ip.layer;
        if (state.gameId === 'hex_fall' && layer > prevLayer) {
          ip.squash = 1.28;
          this.shake = Math.max(this.shake, 0.18);
          this.burst(p.x, p.y, 0xffe86a, 12);
          Sfx.pop();
        }
        ip.layer = layer;
        this.lastPlayerLayer.set(p.id, layer);

        if (this.lastAlive.get(p.id) && !p.alive) {
          this.burst(ip.render.x, ip.render.y, 0xff3b3b, 16);
          this.shake = Math.max(this.shake, state.gameId === 'bumper_brawl' ? 0.14 : 0.28);
          if (state.gameId === 'prison_escape') Sfx.capture();
          else if (state.gameId === 'bumper_brawl') Sfx.bumperFall();
          else Sfx.vanish();
        }
        this.lastAlive.set(p.id, p.alive);
        ip.alive = p.alive;
        if (state.gameId === 'bumper_brawl') {
          ip.angle = p.angle ?? ip.angle;
        }
      }
    }

    // hex fall warn + vanish FX
    if (state.gameId === 'hex_fall') {
      const tiles =
        (state.entities.tiles as Array<{
          key: string;
          solid: boolean;
          fallingAt: number | null;
          x: number;
          y: number;
          layer?: number;
        }>) || [];
      for (const t of tiles) {
        if (t.solid) this.knownSolid.add(t.key);
        if (t.fallingAt && !this.lastFalling.has(t.key)) {
          this.lastFalling.add(t.key);
          this.burst(t.x, t.y, 0xffd200, 10);
          Sfx.tileActivate();
        }
        if (!t.solid && (this.lastFalling.has(t.key) || this.knownSolid.has(t.key))) {
          const col = HexFallWorld.palette(t.layer ?? 0);
          this.burst(t.x, t.y, 0xb24bff, 16);
          this.burst(t.x, t.y, 0xff8c00, 10);
          this.burst(t.x, t.y, col, 8);
          this.fallingAnims.push(
            HexFallWorld.createFalling(t.x, t.y, t.layer ?? 0, col, 34)
          );
          this.lastFalling.delete(t.key);
          this.knownSolid.delete(t.key);
          this.shake = Math.max(this.shake, 0.18);
          Sfx.tileFall();
        }
      }
    }

    if (state.gameId === 'prison_escape' && state.tick !== this.lastPeEventTick) {
      const events =
        (state.entities.events as Array<{
          type: string;
          playerId?: string;
          prisonerId?: string;
          inserted?: number;
        }>) || [];
      if (events.length) {
        this.lastPeEventTick = state.tick;
        const vault = (state.entities.vault as { x: number; y: number; inserted: number }) || {
          x: 0,
          y: 0,
          inserted: 0,
        };
        const keys =
          (state.entities.keys as Array<{ x: number; y: number; state: string }>) || [];
        for (const ev of events) {
          if (ev.type === 'key_pickup') {
            Sfx.keyPickup();
            const carrier = state.players.find((p) => p.id === ev.playerId);
            if (carrier) {
              this.prisonEscapeWorld.onKeyPickup(carrier.x, carrier.y);
              this.burst(carrier.x, carrier.y, 0xffd200, 12);
              this.shake = Math.max(this.shake, 0.08);
            }
          } else if (ev.type === 'key_insert') {
            Sfx.keyInsert();
            this.prisonEscapeWorld.onKeyInsert(ev.inserted ?? vault.inserted, vault.x, vault.y);
            this.burst(vault.x, vault.y - 16, 0xffe86a, 16);
            this.shake = Math.max(this.shake, 0.1);
          } else if (ev.type === 'vault_unlock') {
            Sfx.vaultUnlock();
            this.prisonEscapeWorld.onVaultUnlock(vault.x, vault.y);
            this.burst(vault.x, vault.y, 0x3dff7a, 24);
            this.shake = Math.max(this.shake, 0.18);
          } else if (ev.type === 'capture') {
            Sfx.capture();
            const pr = state.players.find((p) => p.id === ev.prisonerId);
            if (pr) {
              this.prisonEscapeWorld.onCapture(pr.x, pr.y);
              this.burst(pr.x, pr.y, 0xff3b3b, 14);
            }
            this.shake = Math.max(this.shake, 0.14);
          } else if (ev.type === 'escape') {
            Sfx.escapeWin();
            const escaper = state.players.find((p) => p.id === ev.playerId);
            if (escaper) {
              this.prisonEscapeWorld.onEscape(escaper.x, escaper.y);
              this.burst(escaper.x, escaper.y, 0x3dff7a, 28);
            }
            this.shake = Math.max(this.shake, 0.22);
          } else if (ev.type === 'keys_relocated') {
            Sfx.keyRelocate();
            this.prisonEscapeWorld.onKeysRelocated(keys);
            for (const k of keys) {
              if (k.state === 'ground') this.burst(k.x, k.y, 0xffd200, 8);
            }
            this.shake = Math.max(this.shake, 0.06);
          }
        }
      }
    }

    if (state.gameId === 'bumper_brawl') {
      const impacts =
        (state.entities.impacts as Array<{ x: number; y: number; power: number }>) || [];
      if (impacts.length && state.tick !== this.lastImpactTick) {
        this.lastImpactTick = state.tick;
        for (const hit of impacts) {
          this.burst(hit.x, hit.y, 0xffe86a, 6 + Math.floor((hit.power || 1) * 6));
          this.shake = Math.max(this.shake, Math.min(0.16, 0.08 + (hit.power || 0) * 0.06));
          Sfx.bumperHit();
        }
      }
    }

    if (state.gameId === 'king_of_the_hill') {
      const falls =
        (state.entities.falls as Array<{ id: string; x: number; y: number; color: string }>) ||
        [];
      if (falls.length && state.tick !== this.lastKothFallTick) {
        this.lastKothFallTick = state.tick;
        for (const f of falls) {
          this.kothWorld.onFall(f.x, f.y, f.color);
          this.burst(f.x, f.y, 0xffffff, 10);
          this.shake = Math.max(this.shake, 0.12);
          Sfx.kothFall();
        }
      }
      const impacts =
        (state.entities.impacts as Array<{ x: number; y: number; power: number; kind?: string }>) ||
        [];
      if (impacts.length && state.tick !== this.lastImpactTick) {
        this.lastImpactTick = state.tick;
        for (const hit of impacts) {
          if (hit.kind === 'fall') continue;
          this.shake = Math.max(this.shake, Math.min(0.14, 0.06 + (hit.power || 0) * 0.05));
          Sfx.kothBump();
        }
      }
      // occasional score chime while anyone holds the hill
      const onHill = (state.entities.onHill as string[]) || [];
      if (onHill.length && state.tick % 20 === 0 && state.tick !== this.lastKothScoreTick) {
        this.lastKothScoreTick = state.tick;
        Sfx.kothScore();
      }
    }
  }

  update(_t: number, dtMs: number) {
    const dt = Math.min(0.05, dtMs / 1000);
    this.timeAcc += dt;
    if (!this.state) return;

    // Dual source: window held Set + Phaser isDown every frame
    this.syncPhaserHeld();

    this.bg.clear();
    this.graphics.clear();
    this.fx.clear();
    this.overlay.clear();

    // Local humans: predict FIRST from held keys every frame, then gently bleed
    // residual authority error (deadzone). Soft-correct-before-predict was fighting
    // held-key motion → mid-hold stutter / rubber-band at 20Hz.
    // Remote: exponential follow.
    const isBodySwap = this.state?.gameId === 'body_swap';
    const isPrison = this.state?.gameId === 'prison_escape';
    const isKoth = this.state?.gameId === 'king_of_the_hill';
    const isBumper = this.state?.gameId === 'bumper_brawl';
    for (const ip of this.players.values()) {
      const k = 1 - Math.pow(0.001, dt); // smooth exponential
      const isLocal = this.localIds.has(ip.id);
      const remoteBoost = isBodySwap
        ? 52
        : isPrison
          ? 70
          : isKoth
            ? 28
            : isBumper
              ? 26
              : 16;
      if (isLocal) {
        const canPredict = this.localMoveSpeed(ip) > 0;
        if (canPredict) {
          this.predictLocal(ip, dt);
          const ex = ip.target.x - ip.render.x;
          const ey = ip.target.y - ip.render.y;
          const err = Math.hypot(ex, ey);
          if (err > 96) {
            // Teleport / capture / swap — hard-snap only when error is huge
            ip.render.x = ip.target.x;
            ip.render.y = ip.target.y;
          } else if (err > 5) {
            // Gentle bleed; deadzone ≤5px so continuous predict owns the feel
            const corrRate = isPrison || isBodySwap ? 2.8 : 5;
            const corr = Math.min(1, dt * corrRate);
            ip.render.x += ex * corr;
            ip.render.y += ey * corr;
          }
        } else {
          // Bumper etc — authority owns pose (facing+throttle, not WASD translate)
          ip.render.x = ip.target.x;
          ip.render.y = ip.target.y;
        }
      } else {
        const follow = Math.min(
          1,
          isPrison || isBodySwap
            ? Math.max(k * remoteBoost, dt * (isPrison ? 42 : 38))
            : k * remoteBoost
        );
        ip.render.x += (ip.target.x - ip.render.x) * follow;
        ip.render.y += (ip.target.y - ip.render.y) * follow;
      }
      ip.renderLayer += (ip.layer - ip.renderLayer) * Math.min(1, dt * 7);
      ip.squash += (1 - ip.squash) * Math.min(1, dt * 8);
      if (ip.hitFlash > 0) ip.hitFlash = Math.max(0, ip.hitFlash - dt);
      if (ip.alive) {
        ip.trail.push({ x: ip.render.x, y: ip.render.y });
        const maxTrail = isBodySwap ? 4 : isPrison ? 6 : isKoth ? 7 : 8;
        if (ip.trail.length > maxTrail) ip.trail.shift();
      }
    }

    // particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // falling hex debris (rotation + shards)
    if (this.state.gameId === 'hex_fall') {
      HexFallWorld.tickFalling(this.fallingAnims, dt);
    }

    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      // Body Swap: overview camera stays locked on full arena — minimal shake only
      const amp =
        this.state?.gameId === 'body_swap' ||
        this.state?.gameId === 'bumper_brawl' ||
        this.state?.gameId === 'king_of_the_hill'
          ? 4
          : this.state?.gameId === 'prison_escape'
            ? 8
            : 14;
      this.cameras.main.setScroll(
        (Math.random() - 0.5) * this.shake * amp,
        (Math.random() - 0.5) * this.shake * amp
      );
    } else {
      this.cameras.main.setScroll(0, 0);
    }

    const w = this.scale.width;
    const h = this.scale.height;
    const cx = w / 2;
    const cy = h / 2;

    this.drawSky(w, h);

    switch (this.state.gameId) {
      case 'hex_fall':
        this.drawHexFall(cx, cy);
        break;
      case 'bumper_brawl':
        this.drawBumper(cx, cy);
        break;
      case 'prison_escape':
        this.drawPrisonEscape(cx, cy);
        break;
      case 'body_swap':
        this.drawBodySwap(cx, cy);
        break;
      case 'king_of_the_hill':
        this.drawKingOfTheHill(cx, cy);
        break;
    }

    this.drawParticles(cx, cy);
    if (this.shuffleBanner > 0) {
      this.shuffleBanner = Math.max(0, this.shuffleBanner - dt);
    }
    this.hud.setText('');
    this.hud.setVisible(false);
  }

  private skyFor(id: string) {
    switch (id) {
      case 'hex_fall':
        return '#5EC8FF';
      case 'bumper_brawl':
        return '#FF9F1A';
      case 'prison_escape':
        return '#1A1528';
      case 'body_swap':
        return '#4A9EF5';
      case 'king_of_the_hill':
        return '#6EC8FF';
      default:
        return '#5EC8FF';
    }
  }

  private drawSky(w: number, h: number) {
    const g = this.bg;
    if (this.state!.gameId === 'hex_fall') {
      HexFallWorld.drawSky(g, w, h, this.timeAcc);
      return;
    }
    // Body Swap / Prison Escape / Bumper / KOTH draw their own backdrops.
    if (
      this.state!.gameId === 'body_swap' ||
      this.state!.gameId === 'prison_escape' ||
      this.state!.gameId === 'bumper_brawl' ||
      this.state!.gameId === 'king_of_the_hill'
    ) {
      return;
    }
    const top = Phaser.Display.Color.HexStringToColor(this.skyFor(this.state!.gameId));
    g.fillStyle(top.color, 1);
    g.fillRect(0, 0, w, h);
    // soft clouds / blobs
    for (const d of this.bgDecor) {
      g.fillStyle(d.c, d.a);
      g.fillCircle(d.x * w + Math.sin(this.timeAcc + d.x * 8) * 6, d.y * h, d.r);
    }
  }

  private burst(x: number, y: number, color: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 60 + Math.random() * 180;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 40,
        life: 0.35 + Math.random() * 0.35,
        max: 0.7,
        color,
        size: 3 + Math.random() * 5,
      });
    }
  }

  private drawParticles(cx: number, cy: number) {
    const { ox, oy } = this.worldOrigin(cx, cy);
    for (const p of this.particles) {
      const a = Math.max(0, p.life / (p.max || 0.7));
      this.fx.fillStyle(p.color, a);
      this.fx.fillRect(ox + p.x - p.size / 2, oy + p.y - p.size / 2, p.size, p.size);
    }
  }

  private worldOrigin(cx: number, cy: number) {
    if (!this.state) return { ox: cx, oy: cy };
    if (
      this.state.gameId === 'hex_fall' ||
      this.state.gameId === 'bumper_brawl' ||
      this.state.gameId === 'king_of_the_hill'
    ) {
      return { ox: cx, oy: cy };
    }
    if (this.state.gameId === 'prison_escape') {
      const grid = (this.state.entities.grid as number[][]) || [];
      const rows = grid.length;
      const cols = grid[0]?.length || 0;
      return {
        ox: cx - (cols * PE_CELL) / 2,
        // Match PrisonEscapeWorld elevated camera offset
        oy: cy - (rows * PE_CELL) / 2 - 6,
      };
    }
    if (this.state.gameId === 'body_swap') {
      const arena = this.state.entities.arena as { w: number; h: number };
      return { ox: cx - arena.w / 2, oy: cy - arena.h / 2 };
    }
    return { ox: cx, oy: cy };
  }

  private hexColor(c: string) {
    return Phaser.Display.Color.HexStringToColor(c).color;
  }

  private drawStick(
    x: number,
    y: number,
    color: string,
    radius: number,
    highlight: boolean,
    squash = 1,
    flash = 0
  ) {
    const g = this.graphics;
    const sy = squash;
    const sx = 2 - squash;
    const col = flash > 0 ? 0xffffff : this.hexColor(color);
    const r = radius;
    const limb = Math.max(5, r * 0.62);

    // soft diffuse shadow
    g.fillStyle(0x000000, 0.22);
    g.fillEllipse(x, y + r * 1.2, r * 1.25 * sx, r * 0.38);

    // thick limbs (fill + outline)
    const drawLimb = (x1: number, y1: number, x2: number, y2: number) => {
      g.lineStyle(limb + 3.2, 0x111111, 1);
      g.lineBetween(x1, y1, x2, y2);
      g.lineStyle(limb, col, 1);
      g.lineBetween(x1, y1, x2, y2);
    };

    // legs
    drawLimb(x, y + r * 0.32 * sy, x - r * 0.6 * sx, y + r * 1.2 * sy);
    drawLimb(x, y + r * 0.32 * sy, x + r * 0.6 * sx, y + r * 1.2 * sy);
    // arms — slight run pose from squash
    const armSwing = (1.15 - squash) * r * 0.35;
    drawLimb(x, y - r * 0.1 * sy, x - r * 0.85 * sx, y + r * 0.28 * sy - armSwing);
    drawLimb(x, y - r * 0.1 * sy, x + r * 0.85 * sx, y + r * 0.28 * sy + armSwing);
    // body
    drawLimb(x, y - r * 0.4 * sy, x, y + r * 0.42 * sy);

    // head
    const hr = r * 0.72 * Math.max(sx, sy) * 0.95;
    const hy = y - r * 0.88 * sy;
    g.fillStyle(0x111111, 1);
    g.fillCircle(x, hy, hr + 2.2);
    g.fillStyle(col, 1);
    g.fillCircle(x, hy, hr);
    // glossy highlight
    g.fillStyle(0xffffff, 0.4);
    g.fillCircle(x - hr * 0.32, hy - hr * 0.28, hr * 0.28);
    g.fillStyle(0xffffff, 0.15);
    g.fillCircle(x + hr * 0.2, hy + hr * 0.15, hr * 0.14);

    if (highlight) {
      g.lineStyle(3.5, 0xffd200, 0.95);
      g.strokeCircle(x, y - r * 0.15, r * 1.65);
      g.lineStyle(2, 0xffe86a, 0.45);
      g.strokeCircle(x, y - r * 0.15, r * 1.85);
    }
  }

  private drawTrails(ip: { color: string; trail: Vec[] }, ox: number, oy: number) {
    if (ip.trail.length < 2) return;
    for (let i = 0; i < ip.trail.length; i++) {
      const t = ip.trail[i];
      const a = (i / ip.trail.length) * 0.35;
      this.fx.fillStyle(this.hexColor(ip.color), a);
      this.fx.fillCircle(ox + t.x, oy + t.y, 4 + i * 0.4);
    }
  }

  private ensureLabel(id: string, name: string, x: number, y: number) {
    const arcade =
      this.state?.gameId === 'body_swap' ||
      this.state?.gameId === 'hex_fall' ||
      this.state?.gameId === 'prison_escape' ||
      this.state?.gameId === 'bumper_brawl' ||
      this.state?.gameId === 'king_of_the_hill';
    let t = this.labels.get(id);
    if (!t) {
      t = this.add
        .text(x, y, name, {
          fontFamily: arcade
            ? '"Luckiest Guy", Fredoka, Nunito, sans-serif'
            : 'Fredoka, Nunito, sans-serif',
          fontSize: '13px',
          color: '#ffffff',
          stroke: '#111111',
          strokeThickness: arcade ? 5 : 4,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(15);
      this.labels.set(id, t);
    }
    t.setText(name);
    t.setPosition(x, y);
    t.setVisible(true);
    if (id !== '__shuffle__') {
      t.setFontSize(arcade ? 14 : 13);
      t.setAlpha(1);
      t.setDepth(15);
    }
  }

  private hideUnusedLabels(active: Set<string>) {
    for (const [id, t] of this.labels) {
      if (!active.has(id)) t.setVisible(false);
    }
  }

  private drawHexFall(cx: number, cy: number) {
    const w = this.scale.width;
    const h = this.scale.height;
    const layerCount = (this.state!.entities.layerCount as number) || HEX_LAYER_COUNT;
    const hexRadius = (this.state!.entities.hexRadius as number) || HEX_RADIUS;
    const tiles =
      (this.state!.entities.tiles as Array<{
        x: number;
        y: number;
        solid: boolean;
        fallingAt: number | null;
        key: string;
        layer?: number;
      }>) || [];

    // Underfoot warn: brighten tiles players are standing on
    const occupiedKeys = new Set<string>();
    const supportR = 38 * 0.9;
    for (const ip of this.players.values()) {
      if (!ip.alive) continue;
      const layer = Math.round(ip.renderLayer);
      let best: (typeof tiles)[number] | null = null;
      let bestD = supportR * supportR;
      for (const t of tiles) {
        if (!t.solid || (t.layer ?? 0) !== layer) continue;
        const dx = t.x - ip.render.x;
        const dy = t.y - ip.render.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = t;
        }
      }
      if (best) occupiedKeys.add(best.key);
    }

    HexFallWorld.draw({
      bg: this.bg,
      g: this.graphics,
      fx: this.fx,
      cx,
      cy,
      w,
      h,
      time: this.timeAcc,
      layerCount,
      hexRadius,
      tiles,
      falling: this.fallingAnims,
      occupiedKeys,
    });

    // Stick characters + labels (projected); trails/swoosh via HexFallWorld
    const active = new Set<string>();
    const living = [...this.players.values()]
      .filter((ip) => ip.alive)
      .sort((a, b) => b.renderLayer - a.renderLayer || a.render.y - b.render.y);
    for (const ip of living) {
      const p = HexFallWorld.project(cx, cy, ip.render.x, ip.render.y, ip.renderLayer, hexRadius, layerCount);
      HexFallWorld.drawPlayerMotion(this.fx, ip, cx, cy, hexRadius, layerCount);
      this.drawStick(p.x, p.y, ip.color, 15 * p.scale, this.localIds.has(ip.id), ip.squash, ip.hitFlash);
      this.ensureLabel(ip.id, ip.displayName, p.x, p.y - 40 * p.scale);
      active.add(ip.id);
    }
    this.hideUnusedLabels(active);
  }

  private drawMotionSwoosh(ip: InterpPlayer, ox: number, oy: number) {
    const dx = ip.target.x - ip.prev.x;
    const dy = ip.target.y - ip.prev.y;
    const speed = Math.hypot(dx, dy);
    if (speed < 3 || ip.trail.length < 3) return;
    const g = this.fx;
    const n = Math.min(6, ip.trail.length);
    const ang = Math.atan2(dy, dx) + Math.PI;
    for (let i = 0; i < n; i++) {
      const t = ip.trail[ip.trail.length - 1 - i];
      if (!t) continue;
      const a = 0.55 - i * 0.08;
      g.lineStyle(4.2 - i * 0.45, 0xffffff, a);
      const len = 14 + i * 4;
      const sx = ox + t.x + Math.cos(ang) * (8 + i * 5);
      const sy = oy + t.y + 12 + Math.sin(ang) * 2;
      g.lineBetween(sx, sy, sx + Math.cos(ang) * len, sy + Math.sin(ang) * len * 0.35);
      // secondary soft streak
      g.lineStyle(2.2, 0xffffff, a * 0.45);
      g.lineBetween(
        sx + Math.sin(ang) * 5,
        sy - 4,
        sx + Math.cos(ang) * (len * 0.7) + Math.sin(ang) * 5,
        sy - 4 + Math.sin(ang) * len * 0.2
      );
    }
  }

  private drawBumper(cx: number, cy: number) {
    const radius = (this.state!.entities.arenaRadius as number) || 175;
    const impacts =
      (this.state!.entities.impacts as Array<{ x: number; y: number; power: number }>) || [];
    const dt = Math.min(0.05, this.game.loop.delta / 1000);
    this.bumperWorld.draw({
      graphics: this.graphics,
      fx: this.fx,
      bg: this.bg,
      time: this.timeAcc,
      dt,
      width: this.scale.width,
      height: this.scale.height,
      cx,
      cy,
      arenaRadius: radius,
      players: [...this.players.values()],
      localIds: this.localIds,
      impacts,
      ensureLabel: (id, name, x, y) => this.ensureLabel(id, name, x, y),
      hideUnusedLabels: (active) => this.hideUnusedLabels(active),
      drawTrails: (ip, ox, oy) => this.drawTrails(ip, ox, oy),
      burst: (x, y, color, n) => this.burst(x, y, color, n),
    });
  }

  private drawPrisonEscape(cx: number, cy: number) {
    const grid = (this.state!.entities.grid as number[][]) || [];
    const keys =
      (this.state!.entities.keys as Array<{
        id: string;
        x: number;
        y: number;
        state: string;
        carrierId?: string;
      }>) || [];
    const vault = (this.state!.entities.vault as {
      x: number;
      y: number;
      inserted: number;
      unlocked: boolean;
    }) || { x: 0, y: 0, inserted: 0, unlocked: false };
    const exits =
      (this.state!.entities.exits as Array<{ x: number; y: number; r: number }>) || [];
    const beams =
      (this.state!.entities.beams as Array<{
        guardId: string;
        x: number;
        y: number;
        angle: number;
        length: number;
        halfWidth: number;
      }>) || [];
    const captures =
      (this.state!.entities.captures as Array<{
        prisonerId: string;
        guardId: string;
        progress: number;
      }>) || [];

    const dt = Math.min(0.05, this.game.loop.delta / 1000);
    this.prisonEscapeWorld.drawSky(this.bg, this.scale.width, this.scale.height, this.timeAcc);
    this.prisonEscapeWorld.draw({
      graphics: this.graphics,
      fx: this.fx,
      overlay: this.overlay,
      bg: this.bg,
      time: this.timeAcc,
      dt,
      width: this.scale.width,
      height: this.scale.height,
      cx,
      cy,
      grid,
      keys,
      vault,
      exits,
      beams,
      captures,
      players: [...this.players.values()],
      localIds: this.localIds,
      ensureLabel: (id, name, x, y) => this.ensureLabel(id, name, x, y),
      hideUnusedLabels: (active) => this.hideUnusedLabels(active),
      drawTrails: (ip, ox, oy) => this.drawTrails(ip, ox, oy),
    });
  }

  private drawKingOfTheHill(cx: number, cy: number) {
    const arenaRadius = (this.state!.entities.arenaRadius as number) || 268;
    const hillRadius = (this.state!.entities.hillRadius as number) || 58;
    const playerRadius = (this.state!.entities.playerRadius as number) || 16;
    const onHillList = (this.state!.entities.onHill as string[]) || [];
    const impacts =
      (this.state!.entities.impacts as Array<{
        x: number;
        y: number;
        power: number;
        kind?: string;
      }>) || [];
    const spawnPads =
      (this.state!.entities.spawnPads as Array<{ x: number; y: number }>) || [];
    const dt = Math.min(0.05, this.game.loop.delta / 1000);

    this.kothWorld.draw({
      graphics: this.graphics,
      fx: this.fx,
      bg: this.bg,
      time: this.timeAcc,
      dt,
      width: this.scale.width,
      height: this.scale.height,
      cx,
      cy,
      arenaRadius,
      hillRadius,
      playerRadius,
      players: [...this.players.values()],
      localIds: this.localIds,
      onHill: new Set(onHillList),
      impacts,
      spawnPads,
      ensureLabel: (id, name, x, y) => this.ensureLabel(id, name, x, y),
      hideUnusedLabels: (active) => this.hideUnusedLabels(active),
      drawStick: (x, y, color, radius, highlight, squash, flash) =>
        this.drawStick(x, y, color, radius, highlight, squash, flash),
      burst: (x, y, color, n) => this.burst(x, y, color, n),
    });
  }

  private drawBodySwap(cx: number, cy: number) {
    const arena = this.state!.entities.arena as { w: number; h: number };
    const swordRange = (this.state!.entities.swordRange as number) || 54;
    const shufflesDone = (this.state!.entities.shufflesDone as number) || 0;
    const shufflesTotal = (this.state!.entities.shufflesTotal as number) || 3;
    const boards =
      (this.state!.entities.boards as Array<{
        id: string;
        x: number;
        y: number;
        w: number;
        h: number;
      }>) || [];
    const bubbles =
      (this.state!.entities.bubbles as Array<{
        id: string;
        x: number;
        y: number;
        r: number;
      }>) || [];
    const dt = Math.min(0.05, this.game.loop.delta / 1000);

    this.bodySwapWorld.draw({
      graphics: this.graphics,
      fx: this.fx,
      overlay: this.overlay,
      bg: this.bg,
      time: this.timeAcc,
      dt,
      cx,
      cy,
      arena,
      swordRange,
      players: [...this.players.values()],
      boards,
      bubbles,
      localIds: this.localIds,
      shuffleBanner: this.shuffleBanner,
      shufflesDone,
      shufflesTotal,
      ensureLabel: (id, name, x, y) => this.ensureLabel(id, name, x, y),
      hideUnusedLabels: (active) => this.hideUnusedLabels(active),
      onScreenPunch: (amount) => {
        this.shake = Math.max(this.shake, Math.min(0.12, amount * 0.55));
      },
      burst: (x, y, color, n) => this.burst(x, y, color, n),
    });

    if (this.shuffleBanner > 0) {
      const alpha = Math.min(1, this.shuffleBanner * 1.5);
      this.bodySwapWorld.styleShuffleLabel(this.labels.get('__shuffle__'), alpha);
    }
  }
}

