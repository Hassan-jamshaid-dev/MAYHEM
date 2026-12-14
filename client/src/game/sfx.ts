/**
 * Arcade SFX + soft music bed via Web Audio (no asset files).
 * Volumes persist in localStorage; independent SFX / music sliders.
 */

const SFX_KEY = 'mayhem_sfx_vol';
const MUSIC_KEY = 'mayhem_music_vol';

let ctx: AudioContext | null = null;
let sfxGain: GainNode | null = null;
let musicGain: GainNode | null = null;
let musicNodes: AudioNode[] = [];
let musicPlaying = false;
let lastFootstepAt = 0;

let sfxVol = readVol(SFX_KEY, 0.7);
let musicVol = readVol(MUSIC_KEY, 0.35);

function readVol(key: string, fallback: number) {
  try {
    const v = localStorage.getItem(key);
    if (v == null) return fallback;
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;
  } catch {
    return fallback;
  }
}

function writeVol(key: string, v: number) {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    /* ignore */
  }
}

function ensure(): AudioContext | null {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      sfxGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain.gain.value = sfxVol;
      musicGain.gain.value = musicVol;
      sfxGain.connect(ctx.destination);
      musicGain.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  dur = 0.08,
  type: OscillatorType = 'square',
  gain = 0.05,
  slide?: number,
  dest: GainNode | null = null
) {
  const a = ensure();
  if (!a || !sfxGain) return;
  const out = dest || sfxGain;
  const t0 = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide != null) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(out);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

function noiseBurst(dur: number, gain: number, highpass = 400) {
  const a = ensure();
  if (!a || !sfxGain) return;
  const n = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, n, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource();
  src.buffer = buf;
  const filter = a.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = highpass;
  filter.Q.value = 0.7;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(sfxGain);
  src.start();
}

function stopMusicInternal() {
  for (const n of musicNodes) {
    try {
      n.disconnect();
    } catch {
      /* ignore */
    }
  }
  musicNodes = [];
  musicPlaying = false;
}

function startMusicBed() {
  const a = ensure();
  if (!a || !musicGain || musicPlaying || musicVol <= 0.01) return;
  stopMusicInternal();
  musicPlaying = true;

  // Soft two-voice pad — arcade lobby energy without muddy gameplay.
  const freqs = [196, 247, 294, 370];
  const t0 = a.currentTime;
  for (let i = 0; i < freqs.length; i++) {
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = i % 2 === 0 ? 'triangle' : 'sine';
    o.frequency.value = freqs[i];
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.018 - i * 0.002, t0 + 1.2);
    o.connect(g);
    g.connect(musicGain);
    o.start(t0);
    musicNodes.push(o, g);
  }

  // Gentle pulse LFO via gain on a fifth voice
  const pulse = a.createOscillator();
  const pg = a.createGain();
  const lfo = a.createOscillator();
  const lfoGain = a.createGain();
  pulse.type = 'sine';
  pulse.frequency.value = 130.81;
  lfo.type = 'sine';
  lfo.frequency.value = 0.35;
  lfoGain.gain.value = 0.012;
  pg.gain.value = 0.01;
  lfo.connect(lfoGain);
  lfoGain.connect(pg.gain);
  pulse.connect(pg);
  pg.connect(musicGain);
  pulse.start(t0);
  lfo.start(t0);
  musicNodes.push(pulse, pg, lfo, lfoGain);
}

export const AudioSettings = {
  getSfxVolume() {
    return sfxVol;
  },
  getMusicVolume() {
    return musicVol;
  },
  setSfxVolume(v: number) {
    sfxVol = Math.min(1, Math.max(0, v));
    writeVol(SFX_KEY, sfxVol);
    ensure();
    if (sfxGain) sfxGain.gain.value = sfxVol;
  },
  setMusicVolume(v: number) {
    musicVol = Math.min(1, Math.max(0, v));
    writeVol(MUSIC_KEY, musicVol);
    ensure();
    if (musicGain) musicGain.gain.value = musicVol;
    if (musicVol > 0.01) startMusicBed();
    else stopMusicInternal();
  },
  /** Unlock AudioContext on first user gesture + start music bed. */
  unlock() {
    ensure();
    if (musicVol > 0.01) startMusicBed();
  },
};

export const Sfx = {
  /** Generic UI */
  click: () => tone(640, 0.04, 'square', 0.03),
  whoosh: () => tone(280, 0.12, 'triangle', 0.035, 90),
  countdown: (n: number) => {
    if (n <= 0) {
      tone(520, 0.08, 'square', 0.05);
      setTimeout(() => tone(780, 0.14, 'square', 0.045), 60);
      return;
    }
    tone(340 + n * 80, 0.1, 'square', 0.05);
  },
  matchStart: () => {
    tone(440, 0.07, 'square', 0.04);
    setTimeout(() => tone(660, 0.08, 'square', 0.04), 70);
    setTimeout(() => tone(880, 0.12, 'square', 0.045), 140);
  },
  matchEnd: () => {
    tone(500, 0.1, 'triangle', 0.04, 200);
    setTimeout(() => tone(300, 0.16, 'triangle', 0.04, 120), 90);
  },
  winner: () => {
    tone(523, 0.1, 'square', 0.045);
    setTimeout(() => tone(659, 0.1, 'square', 0.04), 100);
    setTimeout(() => tone(784, 0.12, 'square', 0.045), 200);
    setTimeout(() => tone(1046, 0.18, 'square', 0.04), 320);
  },
  results: () => {
    tone(392, 0.08, 'triangle', 0.035);
    setTimeout(() => tone(523, 0.12, 'triangle', 0.04), 90);
  },

  /** Shared gameplay */
  pop: () => tone(520, 0.07, 'square', 0.04, 180),
  land: () => {
    tone(140, 0.06, 'triangle', 0.05);
    noiseBurst(0.05, 0.03, 220);
  },
  hit: () => tone(90, 0.1, 'sawtooth', 0.055, 40),
  collect: () => {
    tone(660, 0.06, 'square', 0.035);
    setTimeout(() => tone(880, 0.08, 'square', 0.03), 50);
  },
  vanish: () => tone(320, 0.12, 'triangle', 0.04, 80),
  eliminate: () => {
    tone(180, 0.14, 'sawtooth', 0.05, 60);
    setTimeout(() => noiseBurst(0.12, 0.04, 180), 40);
  },
  footstep: () => {
    const now = performance.now();
    if (now - lastFootstepAt < 140) return;
    lastFootstepAt = now;
    noiseBurst(0.035, 0.022, 180);
    tone(90, 0.03, 'triangle', 0.018);
  },

  /** Hex Fall */
  tileActivate: () => tone(480, 0.05, 'square', 0.028, 320),
  tileCrack: () => {
    noiseBurst(0.07, 0.035, 600);
    tone(210, 0.08, 'sawtooth', 0.03, 90);
  },
  tileFall: () => {
    tone(260, 0.14, 'triangle', 0.04, 70);
    noiseBurst(0.1, 0.04, 320);
  },
  layerFall: () => {
    tone(160, 0.16, 'sawtooth', 0.045, 55);
    setTimeout(() => noiseBurst(0.08, 0.03, 140), 50);
  },

  /** Prison Escape */
  ping: () => {
    tone(520, 0.06, 'sine', 0.03, 400);
    setTimeout(() => tone(380, 0.1, 'triangle', 0.028, 200), 40);
  },
  capture: () => {
    tone(200, 0.08, 'sawtooth', 0.045, 70);
    setTimeout(() => tone(140, 0.12, 'triangle', 0.04, 50), 50);
    setTimeout(() => noiseBurst(0.1, 0.035, 220), 30);
  },
  keyPickup: () => {
    tone(660, 0.05, 'sine', 0.035, 900);
    setTimeout(() => tone(880, 0.07, 'triangle', 0.03), 40);
  },
  keyInsert: () => {
    tone(320, 0.05, 'square', 0.03, 180);
    setTimeout(() => tone(240, 0.08, 'triangle', 0.035, 100), 45);
  },
  vaultUnlock: () => {
    tone(180, 0.1, 'sawtooth', 0.04, 90);
    setTimeout(() => tone(420, 0.08, 'sine', 0.04, 600), 70);
    setTimeout(() => tone(720, 0.1, 'triangle', 0.035), 140);
  },
  keyRelocate: () => {
    tone(400, 0.04, 'sine', 0.025, 500);
    setTimeout(() => tone(300, 0.05, 'triangle', 0.02), 50);
  },
  escapeWin: () => {
    tone(520, 0.06, 'sine', 0.04, 700);
    setTimeout(() => tone(660, 0.07, 'sine', 0.04), 60);
    setTimeout(() => tone(880, 0.1, 'triangle', 0.04), 120);
  },

  /** Bumper Brawl */
  bumperHit: () => {
    tone(110, 0.07, 'sawtooth', 0.05, 55);
    noiseBurst(0.05, 0.03, 400);
  },
  bumperFall: () => {
    tone(240, 0.12, 'triangle', 0.04, 70);
    setTimeout(() => noiseBurst(0.1, 0.035, 160), 40);
  },

  /** Body Swap */
  swap: () => {
    tone(400, 0.05, 'sine', 0.04, 700);
    setTimeout(() => tone(700, 0.08, 'sine', 0.035, 300), 60);
  },
  swapTarget: () => tone(540, 0.04, 'sine', 0.02),
  swapSuccess: () => {
    tone(360, 0.05, 'sine', 0.04, 820);
    setTimeout(() => tone(720, 0.07, 'sine', 0.04), 55);
    setTimeout(() => tone(960, 0.09, 'triangle', 0.035), 110);
  },
  swapTeleport: () => {
    noiseBurst(0.06, 0.03, 900);
    tone(500, 0.08, 'sine', 0.035, 1200);
  },
  swapArrive: () => {
    tone(220, 0.07, 'triangle', 0.045);
    noiseBurst(0.05, 0.028, 280);
  },
  swapFail: () => {
    tone(180, 0.08, 'square', 0.035, 90);
    setTimeout(() => tone(120, 0.1, 'square', 0.03), 70);
  },

  /** King of the Hill */
  kothBump: () => {
    tone(140, 0.06, 'sawtooth', 0.045, 70);
    noiseBurst(0.04, 0.028, 350);
  },
  kothDash: () => {
    tone(280, 0.05, 'triangle', 0.03, 400);
    noiseBurst(0.04, 0.022, 600);
  },
  kothFall: () => {
    tone(220, 0.1, 'triangle', 0.035, 80);
    setTimeout(() => noiseBurst(0.08, 0.03, 180), 35);
  },
  kothScore: () => {
    tone(520, 0.03, 'sine', 0.018, 900);
  },
};
