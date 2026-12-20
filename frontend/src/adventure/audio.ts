import { type Cue, type Point, dist } from "./types";
// Original layered Foley. Frequency sweeps, filtered noise and inharmonic
// resonances are rendered once per cue, then shared by short-lived voices.
type Layer = [
  start: number,
  length: number,
  from: number,
  to: number,
  gain: number,
  texture?: "air" | "wood" | "voice" | "bell",
];
const thud: Layer = [0, 0.21, 168, 43, 0.55, "wood"];
const snap: Layer = [0, 0.07, 5300, 1050, 0.63, "air"];
const splash: Layer = [0, 0.47, 1600, 420, 0.34, "air"];
const ping: Layer = [0, 0.22, 880, 880, 0.17, "bell"];
const chime = (...notes: number[]): Layer[] =>
  notes.map((n, i) => [i * 0.115, 0.58, n, n, 0.2, "bell"]);
const recipes: Record<Cue, Layer[]> = {
  step: [
    [0, 0.17, 820, 160, 0.25, "air"],
    [0.042, 0.14, 2600, 900, 0.12, "air"],
    [0, 0.1, 105, 55, 0.08],
  ],
  axe: [snap, thud, [0.018, 0.135, 465, 310, 0.21, "wood"]],
  crack: [
    snap,
    [0.056, 0.12, 2100, 660, 0.44, "air"],
    [0.14, 0.095, 690, 240, 0.23, "wood"],
  ],
  fall: [
    [0, 0.78, 210, 61, 0.26, "voice"],
    [0.19, 0.87, 3200, 220, 0.55, "air"],
    [0.72, 0.43, 133, 29, 0.7, "wood"],
    [0.75, 0.51, 900, 210, 0.6, "air"],
  ],
  repair: [
    thud,
    [0, 0.19, 2040, 1850, 0.12, "bell"],
    [0.16, 0.12, 800, 330, 0.31, "wood"],
  ],
  saw: [
    [0, 0.32, 750, 3900, 0.39, "air"],
    [0.33, 0.34, 3600, 660, 0.32, "air"],
    [0, 0.64, 135, 195, 0.075, "voice"],
  ],
  place: [
    [0, 0.12, 288, 131, 0.37, "wood"],
    [0.07, 0.23, 145, 51, 0.54, "wood"],
    ...chime(392, 587),
  ],
  forge: [
    snap,
    [0, 0.55, 1120, 1104, 0.2, "bell"],
    [0.016, 0.38, 2890, 2880, 0.12, "bell"],
  ],
  pistol: [
    snap,
    [0, 0.34, 1960, 66, 0.91, "air"],
    [0, 0.16, 228, 54, 0.62],
    [0.16, 0.24, 900, 100, 0.18, "air"],
  ],
  rifle: [
    [0, 0.09, 8000, 480, 0.98, "air"],
    [0, 0.31, 141, 33, 0.75, "wood"],
    [0.05, 0.65, 1600, 65, 0.8, "air"],
    [0.32, 0.4, 660, 120, 0.27, "air"],
  ],
  bow: [
    [0, 0.19, 415, 124, 0.35, "wood"],
    [0.02, 0.33, 5200, 1100, 0.3, "air"],
  ],
  arrow: [
    [0, 0.04, 3550, 1500, 0.48, "air"],
    [0.015, 0.11, 510, 92, 0.41, "wood"],
  ],
  hit: [thud, [0, 0.09, 960, 130, 0.43, "air"]],
  howl: [
    [0, 2.33, 380, 555, 0.19, "voice"],
    [0.23, 2.61, 340, 465, 0.084, "voice"],
  ],
  bear: [
    [0, 1.34, 104, 48, 0.41, "voice"],
    [0.05, 1.1, 1000, 188, 0.32, "air"],
  ],
  growl: [
    [0, 0.86, 117, 74, 0.29, "voice"],
    [0.02, 0.68, 470, 192, 0.29, "air"],
  ],
  maul: [
    [0, 0.36, 185, 47, 0.4, "voice"],
    [0.14, 0.23, 1900, 340, 0.42, "air"],
  ],
  wolfDown: [
    [0, 0.62, 560, 146, 0.21, "voice"],
    [0.24, 0.4, 740, 122, 0.15, "air"],
  ],
  bearDown: [
    [0, 1.18, 131, 31, 0.45, "voice"],
    [0.57, 0.53, 440, 110, 0.37, "air"],
  ],
  bandage: [
    [0, 0.22, 2600, 650, 0.25, "air"],
    [0.16, 0.29, 5000, 1850, 0.17, "air"],
    [0.26, 0.1, 340, 180, 0.1, "wood"],
  ],
  surgery: [
    [0, 0.09, 2300, 1600, 0.06, "bell"],
    [0.14, 0.27, 1200, 1150, 0.09, "bell"],
    [0.2, 0.18, 4400, 900, 0.16, "air"],
  ],
  ignite: [
    [0, 0.62, 420, 3200, 0.52, "air"],
    [0, 0.34, 78, 184, 0.2, "wood"],
    [0.18, 0.12, 7000, 1500, 0.29, "air"],
  ],
  out: [
    [0, 0.84, 4200, 130, 0.39, "air"],
    [0.02, 0.31, 335, 76, 0.07],
  ],
  water: [
    splash,
    [0.02, 0.13, 420, 880, 0.16],
    [0.13, 0.16, 520, 1240, 0.13],
    [0.3, 0.1, 630, 1460, 0.09],
  ],
  fish: [
    [0, 0.24, 3200, 1200, 0.18, "air"],
    [0.18, 0.43, 690, 1750, 0.32, "air"],
    [0.18, 0.14, 318, 730, 0.18],
  ],
  pickup: [
    [0, 0.12, 420, 750, 0.14, "wood"],
    [0.063, 0.25, 1070, 1070, 0.13, "bell"],
  ],
  click: [
    [0, 0.054, 660, 405, 0.09, "wood"],
    [0, 0.029, 2300, 600, 0.12, "air"],
  ],
  inventory: [ping, [0.057, 0.22, 1175, 1175, 0.12, "bell"]],
  message: chime(587, 740),
  complete: chime(440, 659, 880),
  discover: chime(392, 494, 740, 988),
  dawn: chime(294, 440, 587, 740),
  dusk: chime(494, 370, 294),
};
function synth(a: AudioContext, layers: Layer[]) {
  const rate = 24000,
    b = a.createBuffer(
      1,
      Math.ceil(rate * Math.max(...layers.map(([t, d]) => t + d))) + 1,
      rate,
    ),
    data = b.getChannelData(0);
  for (const [at, len, from, to, gain, type] of layers) {
    let phase = 0,
      noise = 0;
    for (let i = 0; i < len * rate; i++) {
      const t = i / rate,
        u = t / len,
        voice = type === "voice",
        hz =
          (from + (to - from) * u) *
          (voice ? 1 + 0.035 * Math.sin(t * 34) + 0.18 * Math.sin(u * 5) : 1);
      phase += (Math.PI * 2 * hz) / rate;
      const sine = Math.sin(phase);
      noise += (Math.random() * 2 - 1 - noise) * Math.min(1, hz / 4700);
      const tone =
        type === "air"
          ? noise
          : type === "bell"
            ? sine +
              0.23 * Math.sin(phase * 2.76) +
              0.09 * Math.sin(phase * 4.2)
            : type === "wood"
              ? sine + 0.35 * Math.sin(phase * 1.54) + 0.25 * noise
              : voice
                ? (sine +
                    0.42 * Math.sin(2 * phase) +
                    0.25 * Math.sin(3 * phase)) *
                  (0.78 + 0.22 * Math.sin(83 * t))
                : sine;
      const env = voice
        ? Math.sin(Math.PI * u) ** 0.72
        : Math.min(1, t / 0.003) * (1 - u) ** (type === "air" ? 1.6 : 3);
      data[Math.floor(at * rate) + i] += tone * gain * env;
    }
  }
  return b;
}
export class Soundscape {
  context?: AudioContext;
  muted = false;
  levels = { music: 0.33, effects: 0.65, ambient: 0.45 };
  master!: GainNode;
  buses!: Record<keyof typeof this.levels, GainNode>;
  layers: GainNode[] = [];
  bank = new Map<string, AudioBuffer>();
  last = new Map<string, number>();
  listener: Point = { x: 32, y: 32 };
  next = 0;
  ember = 0;
  beat = 0;
  voices = 0;
  constructor() {
    try {
      const saved = JSON.parse(
        localStorage.getItem("below-zero:audio") || "null",
      );
      if (saved) {
        this.muted = saved.muted;
        Object.assign(this.levels, saved.levels);
      }
    } catch {}
  }
  persist() {
    try {
      localStorage.setItem(
        "below-zero:audio",
        JSON.stringify({ muted: this.muted, levels: this.levels }),
      );
    } catch {}
  }
  enable() {
    if (!window.AudioContext) return;
    if (this.context) {
      if (this.context.state === "suspended") void this.context.resume();
      return;
    }
    const a = (this.context = new AudioContext());
    const limiter = a.createDynamicsCompressor();
    limiter.threshold.value = -14;
    limiter.ratio.value = 5;
    this.master = a.createGain();
    this.master.gain.value = 0;
    this.master.connect(limiter).connect(a.destination);
    const bus = () => {
      const b = a.createGain();
      b.connect(this.master);
      return b;
    };
    this.buses = { music: bus(), ambient: bus(), effects: bus() };
    for (const hz of [280, 5400]) {
      const b = a.createBuffer(1, 24000 * 9, 24000),
        data = b.getChannelData(0);
      let v = 0;
      for (let i = 0; i < data.length; i++) {
        v += ((Math.random() * 2 - 1 - v) * hz) / 10000;
        data[i] =
          v * (0.67 + 0.26 * Math.sin((i * 2 * Math.PI * 3) / data.length));
      }
      const s = a.createBufferSource(),
        g = a.createGain();
      g.gain.value = 0;
      s.buffer = b;
      s.loop = true;
      s.connect(g).connect(this.buses.ambient);
      s.start();
      this.layers.push(g);
    }
  }
  update(weather: string, fire: number, night: boolean, listener: Point) {
    this.listener = listener;
    const a = this.context;
    if (!a) return;
    const t = a.currentTime;
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.68, t, 0.03);
    for (const k of ["music", "effects", "ambient"] as const)
      this.buses[k].gain.setTargetAtTime(this.levels[k], t, 0.04);
    const storm = weather === "Blizzard";
    const levels = [
      (storm ? 0.97 : 0.42) + 0.08 * Math.sin(t * 0.9),
      storm ? 0.14 : weather === "Snowfall" ? 0.056 : 0.006,
    ];
    this.layers.forEach((g, i) => g.gain.setTargetAtTime(levels[i], t, 0.25));
    if (fire > 0 && !this.muted && this.levels.ambient && t > this.ember) {
      const pop = Math.random() < 0.22;
      this.voice(
        pop ? "emberPop" : "emberTick",
        pop
          ? [
              [0, 0.038, 2900, 500, 0.42, "air"],
              [0.008, 0.065, 510, 190, 0.16, "wood"],
              [0.072, 0.018, 2200, 850, 0.18, "air"],
            ]
          : [
              [0, 0.016, 3200, 600, 0.24, "air"],
              [0.006, 0.045, 720, 230, 0.11, "wood"],
            ],
        this.buses.ambient,
        fire * (0.13 + 0.18 * Math.random()),
        Math.max(-0.7, Math.min(0.7, (32 - listener.x) / 9)),
        0.72 + 0.55 * Math.random(),
      );
      this.ember = t + 0.08 + Math.random() ** 2 * 0.82;
    }
    if (!this.muted && t > this.next && this.levels.music) {
      const notes = night
        ? [147, 220, 262, 330, 196, 247, 220, 165]
        : [196, 294, 370, 440, 494, 330, 247, 294];
      const n = notes[this.beat++ % notes.length];
      this.voice(
        "note" + n,
        [
          [0, 4, n, n, 0.125, "bell"],
          [0.06, 4, n / 2, n / 2, 0.12],
          [0.45, 2.2, n * 1.5, n * 1.5, 0.05],
        ],
        this.buses.music,
        1,
        0,
        1,
      );
      this.next = t + (night ? 2.7 : 1.85);
    }
  }
  voice(
    key: string,
    layers: Layer[],
    bus: GainNode,
    gain: number,
    pan: number,
    rate: number,
  ) {
    const a = this.context!;
    if (!this.bank.has(key)) this.bank.set(key, synth(a, layers));
    const src = a.createBufferSource(),
      v = a.createGain(),
      st = a.createStereoPanner();
    src.buffer = this.bank.get(key)!;
    src.playbackRate.value = rate;
    st.pan.value = pan;
    v.gain.value = gain;
    src.connect(v).connect(st).connect(bus);
    this.voices++;
    src.onended = () => {
      this.voices--;
      src.disconnect();
      v.disconnect();
      st.disconnect();
    };
    src.start();
  }
  play(key: Cue, at?: Point) {
    const a = this.context;
    if (!a || this.muted || !this.levels.effects || this.voices > 19) return;
    const t = a.currentTime;
    if (
      t - (this.last.get(key) ?? -10) <
      (key === "step"
        ? 0.26
        : key === "click"
          ? 0.05
          : key === "growl"
            ? 1.1
            : 0.15)
    )
      return;
    this.last.set(key, t);
    this.voice(
      key,
      recipes[key],
      this.buses.effects,
      at?.x !== undefined
        ? Math.max(0.14, 1 / (1 + dist(at, this.listener) * 0.095))
        : 1,
      at ? Math.max(-0.85, Math.min(0.85, (at.x - this.listener.x) / 12)) : 0,
      0.95 + Math.random() * 0.1,
    );
  }
}
