// Offline render of the whole dance mix (for listening, loudness numbers and the voice-count test). Same recipes, same gains and the
// same master chain as the live engine: dance bus (dry + one room) -> fx 0.8 -> 9 kHz low-pass -> master -> compressor -> out.
import { DURATION, danceHits } from "./danceScore";
import { REGISTRY } from "./registry";
import { BUILDERS, LOOPS, makeDanceBus, makeNoise } from "./synth";

export const RENDER_SECONDS = 16.6;
const T0 = 0.1; // the dance starts a little after 0 so nothing is clipped at the front

export interface RenderOpts {
  /** ids to leave out (e.g. ["dance.muhali"]) for level tuning */
  mute?: string[];
}

/** Schedule the whole 15 s dance into `out` on `ctx` (live or offline). Returns the most one-shot voices alive at once (voice life = dur + 0.2 s, as in the engine). */
export function renderDanceTo(ctx: BaseAudioContext, out: AudioNode, o: RenderOpts = {}): { maxVoices: number } {
  const { white, pink } = makeNoise(ctx);
  const master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  master.connect(comp).connect(out);
  const fx = ctx.createGain();
  fx.gain.value = 0.8;
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 9000;
  lp.Q.value = 0.5;
  fx.connect(lp).connect(master);
  const bus = makeDanceBus(ctx, pink, fx);
  const rig = (dst: AudioNode, t: number) => ({ ctx, out: dst, t, rate: 1, white, pink });
  const mute = new Set(o.mute ?? []);

  const spans: [number, number][] = [];
  for (const h of danceHits(0, DURATION + 0.5)) {
    if (mute.has(h.id)) continue;
    const g = ctx.createGain();
    g.gain.value = REGISTRY[h.id].gain * h.vol;
    g.connect(bus);
    const t = T0 + h.t + h.dt;
    const dur = BUILDERS[h.id](rig(g, t));
    spans.push([t, t + dur + 0.2]);
  }
  const loopHead = (id: string, fadeIn: number, fadeOut: number, tail: number) => {
    const g = ctx.createGain();
    const lv = REGISTRY[id].gain;
    g.gain.setValueAtTime(0, 0);
    g.gain.setValueAtTime(0, T0);
    g.gain.linearRampToValueAtTime(lv, T0 + fadeIn);
    g.gain.setValueAtTime(lv, T0 + tail);
    g.gain.linearRampToValueAtTime(0, T0 + tail + fadeOut);
    g.connect(bus);
    LOOPS[id](rig(g, T0)); // never stopped: the gain ramp ends it, the context ends the sources
  };
  if (!mute.has("dance.ponga")) loopHead("dance.ponga", 2, 1.2, DURATION);
  if (!mute.has("dance.muhali")) loopHead("dance.muhali", 0.05, 0.6, DURATION);

  let maxVoices = 0;
  for (const [a] of spans) maxVoices = Math.max(maxVoices, spans.filter(([s, e]) => s <= a && a < e).length);
  return { maxVoices };
}

/** ?debug: render the dance to 16-bit mono PCM (base64) with its peak / RMS in dB, for the report and for listening. */
export async function renderBajaPcm(o: RenderOpts = {}) {
  const SR = 44100;
  const off = new OfflineAudioContext(1, Math.ceil(SR * RENDER_SECONDS), SR);
  const { maxVoices } = renderDanceTo(off, off.destination, o);
  const d = (await off.startRendering()).getChannelData(0);
  let pk = 0;
  let ss = 0;
  const i16 = new Int16Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const a = Math.abs(d[i]);
    if (a > pk) pk = a;
    ss += d[i] * d[i];
    i16[i] = Math.max(-1, Math.min(1, d[i])) * 32767;
  }
  let bin = "";
  const u8 = new Uint8Array(i16.buffer);
  for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192));
  return { pcm: btoa(bin), sr: SR, maxVoices, peakDb: 20 * Math.log10(pk), rmsDb: 10 * Math.log10(ss / d.length) };
}
