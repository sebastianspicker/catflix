/** Pure, browser-free voice plans for synthesized scene sound. No Web Audio types here. */

export interface GainPoint { readonly atMs: number; readonly gain: number; }
interface OscillatorLayer {
  readonly kind: "oscillator";
  readonly waveform: "sine";
  /** Linear glide from the first frequency to the second, in Hz. */
  readonly frequencyHz: readonly [number, number];
  readonly filterCutoffHz: number;
  readonly gain: readonly GainPoint[];
}
interface NoiseLayer {
  readonly kind: "noise";
  readonly filterType: "lowpass" | "highpass" | "bandpass";
  readonly filterCutoffHz: number;
  readonly filterQ: number;
  readonly gain: readonly GainPoint[];
}
export type VoiceLayer = OscillatorLayer | NoiseLayer;
export interface VoicePlan { readonly layers: readonly VoiceLayer[]; }

// Recipe limits: layer peak gain <= 0.8 before the master stage, onset >= 15 ms so nothing startles,
// and no event loops or runs longer than 1.2 s.
/** No partial or filter cutoff exceeds this, keeping every event below ultrasonic content. */
export const MAX_FREQUENCY_HZ = 16_000;

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function hashKind(kind: string): number {
  let hash = 2_166_136_261;
  for (let index = 0; index < kind.length; index += 1) {
    hash ^= kind.charCodeAt(index);
    hash = Math.imul(hash, 16_777_619);
  }
  return hash >>> 0;
}

const jitter = (random: () => number, min: number, max: number): number => min + (max - min) * random();
const clampHz = (value: number): number => Math.min(MAX_FREQUENCY_HZ, Math.max(0, value));
const silence = (atMs: number): GainPoint => ({ atMs, gain: 0 });

function grainEnvelope(cursor: number, attackMs: number, holdMs: number, releaseMs: number, peakGain: number): GainPoint[] {
  return [silence(cursor), { atMs: cursor + attackMs, gain: peakGain }, { atMs: cursor + attackMs + holdMs, gain: peakGain * 0.5 }, silence(cursor + attackMs + holdMs + releaseMs)];
}

/** A soft 2-3 note chirp with a gentle pitch glide; never a rapid alarm-like trill. Each note adds an octave partial and a tiny bandpassed click. */
function ordinaryCallPlan(random: () => number): VoicePlan {
  const noteCount = random() < 0.5 ? 2 : 3;
  const layers: VoiceLayer[] = [];
  let cursor = 0;
  for (let note = 0; note < noteCount; note += 1) {
    const attackMs = jitter(random, 20, 40);
    const holdMs = jitter(random, 60, 100);
    const releaseMs = jitter(random, 40, 70);
    const startHz = jitter(random, 2_200, 4_200);
    const endHz = startHz + jitter(random, -400, 500);
    const peak = jitter(random, 0.35, 0.55);
    layers.push({ kind: "oscillator", waveform: "sine", filterCutoffHz: 6_000, frequencyHz: [clampHz(startHz), clampHz(endHz)], gain: grainEnvelope(cursor, attackMs, holdMs, releaseMs, peak) });
    layers.push({ kind: "oscillator", waveform: "sine", filterCutoffHz: 12_000, frequencyHz: [clampHz(startHz * 2), clampHz(endHz * 2)], gain: grainEnvelope(cursor, attackMs, holdMs, releaseMs, peak * 0.3) });
    layers.push({ kind: "noise", filterType: "bandpass", filterCutoffHz: clampHz(startHz * 1.3), filterQ: .9, gain: grainEnvelope(cursor, jitter(random, 15, 20), jitter(random, 0, 5), jitter(random, 20, 40), peak * 0.4) });
    cursor += attackMs + holdMs + releaseMs + (note < noteCount - 1 ? jitter(random, 40, 90) : 0);
  }
  return { layers };
}

/** Irregular soft grains in one layer: quiet, never evenly spaced, and always faded in and out. */
function grains(random: () => number, count: number, gapMs: readonly [number, number], shape: { attack: readonly [number, number]; hold: readonly [number, number]; release: readonly [number, number]; peak: readonly [number, number] }, from = 0): GainPoint[] {
  const points: GainPoint[] = [];
  let cursor = from;
  for (let grain = 0; grain < count; grain += 1) {
    const attackMs = jitter(random, ...shape.attack), holdMs = jitter(random, ...shape.hold), releaseMs = jitter(random, ...shape.release);
    points.push(...grainEnvelope(cursor, attackMs, holdMs, releaseMs, jitter(random, ...shape.peak)));
    cursor += attackMs + holdMs + releaseMs + jitter(random, ...gapMs);
  }
  return points;
}
const scaled = (points: readonly GainPoint[], share: number): GainPoint[] => points.map(({ atMs, gain }) => ({ atMs, gain: gain * share }));
const band = (hz: number, q: number, gain: readonly GainPoint[]): NoiseLayer => ({ kind: "noise", filterType: "bandpass", filterCutoffHz: clampHz(hz), filterQ: q, gain });

/** Three to five wingbeats: air pushed by the wing below, feathers brushing above, swelling and fading as one. */
function wingPlan(random: () => number): VoicePlan {
  const beats = 3 + Math.floor(random() * 3), points: GainPoint[] = [];
  let cursor = 0;
  for (let beat = 0; beat < beats; beat += 1) {
    const attackMs = jitter(random, 26, 40), releaseMs = jitter(random, 52, 72), swell = Math.sin((beat + .8) / (beats + .6) * Math.PI);
    points.push(...grainEnvelope(cursor, attackMs, 12, releaseMs, jitter(random, .23, .3) * swell));
    cursor += attackMs + 12 + releaseMs + jitter(random, 4, 14);
  }
  return { layers: [band(jitter(random, 900, 1_500), .7, points), band(jitter(random, 4_200, 6_200), .6, scaled(points, .55))] };
}

/** A low wash with a light trickle above it and one to three soft rising bubbles. */
function quietWaterPlan(random: () => number): VoicePlan {
  const durationMs = jitter(random, 800, 1_150);
  const washPoints: GainPoint[] = [silence(0), { atMs: jitter(random, 40, 80), gain: jitter(random, 0.25, 0.38) }, { atMs: durationMs * .6, gain: jitter(random, 0.16, 0.26) }, silence(durationMs)];
  const layers: VoiceLayer[] = [
    { kind: "noise", filterType: "lowpass", filterCutoffHz: jitter(random, 600, 1_200), filterQ: 0.7, gain: washPoints },
    band(jitter(random, 2_600, 4_200), .5, grains(random, 5 + Math.floor(random() * 3), [10, 50], { attack: [18, 34], hold: [10, 24], release: [36, 60], peak: [.17, .32] })),
  ];
  const bubbleCount = 1 + Math.floor(random() * 3);
  for (let bubble = 0; bubble < bubbleCount; bubble += 1) {
    const start = jitter(random, 60, durationMs - 200), startHz = jitter(random, 400, 700);
    layers.push({
      kind: "oscillator", waveform: "sine", filterCutoffHz: 3_000,
      frequencyHz: [clampHz(startHz), clampHz(startHz + jitter(random, 300, 600))],
      gain: grainEnvelope(start, jitter(random, 20, 35), jitter(random, 20, 40), jitter(random, 40, 70), jitter(random, 0.12, 0.24)),
    });
  }
  return { layers };
}

/** Dry paper: light crackle above, the soft body of a folding sheet below. */
function paperFlutterPlan(random: () => number): VoicePlan {
  const points = grains(random, 5 + Math.floor(random() * 3), [8, 34], { attack: [15, 28], hold: [6, 14], release: [18, 34], peak: [.16, .3] });
  return { layers: [
    { kind: "noise", filterType: "highpass", filterCutoffHz: jitter(random, 4_500, 6_500), filterQ: 0.7, gain: scaled(points, .8) },
    band(jitter(random, 1_600, 2_600), .7, scaled(points, .7)),
  ] };
}

/** Small feet in dry leaves: a rustle in irregular grains, with short pauses. */
function leafScratchPlan(random: () => number): VoicePlan {
  const first = 3 + Math.floor(random() * 3), second = 3 + Math.floor(random() * 2), shape = { attack: [16, 26], hold: [10, 20], release: [20, 36], peak: [.08, .145] } as const;
  const start = grains(random, first, [8, 26], shape), points = [...start, ...grains(random, second, [8, 26], shape, (start.at(-1)?.atMs ?? 0) + jitter(random, 70, 150))];
  return { layers: [band(jitter(random, 1_300, 2_200), .7, points), band(jitter(random, 5_000, 7_500), .6, scaled(points, .6))] };
}

/** A string drawn over fabric: overlapping soft grains, each at its own height (one layer per grain, as a layer has one filter). */
function fabricDragPlan(random: () => number): VoicePlan {
  const grainCount = 9 + Math.floor(random() * 4), slotMs = jitter(random, 640, 860) / grainCount;
  const layers: VoiceLayer[] = [];
  let cursor = 0;
  for (let grain = 0; grain < grainCount; grain += 1) {
    layers.push(band(jitter(random, 1_500, 7_000), jitter(random, .6, 1.1), grainEnvelope(cursor, jitter(random, 20, 36), jitter(random, 10, 22), jitter(random, 40, 70), jitter(random, 0.1, 0.17))));
    cursor += slotMs * jitter(random, 0.8, 1.2);
  }
  return { layers };
}

/** Tiny light feet on wood: short, dry taps in irregular grains, each with a faint tick of claws. */
function scurryPlan(random: () => number): VoicePlan {
  const points = grains(random, 6 + Math.floor(random() * 4), [10, 48], { attack: [15, 18], hold: [2, 7], release: [14, 26], peak: [.1, .2] });
  return { layers: [band(jitter(random, 750, 1_200), 1.1, points), band(jitter(random, 3_200, 4_800), .9, scaled(points, .45))] };
}

const recipes: Record<string, (random: () => number) => VoicePlan> = {
  "ordinary-call": ordinaryCallPlan,
  wing: wingPlan,
  "quiet-water": quietWaterPlan,
  "paper-flutter": paperFlutterPlan,
  "leaf-scratch": leafScratchPlan,
  "fabric-drag": fabricDragPlan,
  scurry: scurryPlan,
};

/** Deterministic per kind and seed; unknown kinds stay silent rather than throwing. */
export function voicePlanFor(kind: string, seed: number): VoicePlan {
  const recipe = recipes[kind];
  if (!recipe) return { layers: [] };
  const random = mulberry32((hashKind(kind) ^ Math.imul(seed | 0, 2_654_435_761)) >>> 0);
  return recipe(random);
}
