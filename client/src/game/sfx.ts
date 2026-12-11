/** Tiny Web Audio beeps — no asset files required. */

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function beep(
  freq: number,
  dur = 0.08,
  type: OscillatorType = 'square',
  gain = 0.045,
  slide?: number
) {
  const a = ac();
  if (!a) return;
  const t0 = a.currentTime;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide != null) o.frequency.exponentialRampToValueAtTime(Math.max(40, slide), t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g);
  g.connect(a.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const Sfx = {
  pop: () => beep(520, 0.07, 'square', 0.04, 180),
  land: () => beep(140, 0.06, 'triangle', 0.05),
  hit: () => beep(90, 0.1, 'sawtooth', 0.055, 40),
  collect: () => {
    beep(660, 0.06, 'square', 0.035);
    setTimeout(() => beep(880, 0.08, 'square', 0.03), 50);
  },
  vanish: () => beep(320, 0.12, 'triangle', 0.04, 80),
  swap: () => {
    beep(400, 0.05, 'sine', 0.04, 700);
    setTimeout(() => beep(700, 0.08, 'sine', 0.035, 300), 60);
  },
};
