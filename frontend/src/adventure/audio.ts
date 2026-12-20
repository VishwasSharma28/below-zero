import type { Cue } from "./types";
export class Soundscape {
  context?: AudioContext;
  master?: GainNode;
  wind?: GainNode;
  fire?: GainNode;
  volume = 0.35;
  muted = true;
  enable() {
    if (!window.AudioContext) return;
    if (this.context) {
      void this.context.resume();
      return;
    }
    const a = (this.context = new AudioContext()),
      master = (this.master = a.createGain());
    master.gain.value = 0;
    master.connect(a.destination);
    const noise = (freq: number) => {
      const src = a.createBufferSource(),
        filter = a.createBiquadFilter(),
        gain = a.createGain();
      src.buffer = a.createBuffer(1, a.sampleRate * 4, a.sampleRate);
      const wave = src.buffer.getChannelData(0);
      for (let i = 0; i < wave.length; i++)
        wave[i] =
          (Math.random() * 2 - 1) *
          (freq > 1000 && Math.random() < 0.993 ? 0.02 : 1);
      filter.frequency.value = freq;
      gain.gain.value = 0;
      src.loop = true;
      src.connect(filter).connect(gain).connect(master);
      src.start();
      return gain;
    };
    this.wind = noise(340);
    this.fire = noise(4000);
  }
  update(storm: boolean, fire: boolean) {
    if (!this.context) return;
    const t = this.context.currentTime;
    this.master!.gain.setTargetAtTime(this.muted ? 0 : this.volume, t, 0.05);
    this.wind!.gain.setTargetAtTime(
      storm ? 0.95 : 0.24 + 0.05 * Math.sin(t),
      t,
      0.2,
    );
    this.fire!.gain.setTargetAtTime(fire ? 0.9 : 0, t, 0.3);
  }
  play(key: Cue) {
    if (this.muted || !this.context) return;
    const a = this.context,
      o = a.createOscillator(),
      g = a.createGain(),
      t = a.currentTime;
    const [freq, end, len, volume] = {
      step: [110, 38, 0.075, 0.07],
      axe: [240, 52, 0.15, 0.23],
      repair: [1600, 400, 0.12, 0.09],
      growl: [93, 36, 1, 0.14],
      hit: [180, 23, 0.23, 0.28],
      pickup: [450, 910, 0.21, 0.13],
      message: [700, 540, 0.32, 0.08],
      click: [390, 305, 0.09, 0.1],
    }[key];
    o.type =
      key === "growl" ? "sawtooth" : key === "axe" ? "square" : "triangle";
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(end, t + len);
    g.gain.setValueAtTime(volume, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + len);
    o.connect(g).connect(this.master!);
    o.start();
    o.stop(t + len);
  }
}
