// The story's clock. Everything here is a pure function of `s`, the scroll position in
// screens, which is why scrolling back plays the whole page in reverse for free.

/** Scroll length of the film, in screens. The stage unpins after it. */
export const FILM_END = 8.4;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

/** 0 before `from`, 1 after `to`, eased in between. */
export function ramp(x: number, from: number, to: number): number {
  const k = clamp01((x - from) / (to - from));
  return k * k * (3 - 2 * k);
}

export type SceneId = "hero" | "sample" | "voice" | "type" | "speak" | "download";

interface Scene {
  /** Caption window: starts to show, fully shown, starts to leave, gone. */
  window: readonly [number, number, number, number];
  /** Where the scene reads best: used for links, keyboard focus and the still layout. */
  rest: number;
}

export const SCENES: Record<SceneId, Scene> = {
  hero: { window: [-2, -1, 0.2, 0.42], rest: 0 },
  sample: { window: [0.9, 1.15, 2.1, 2.35], rest: 2 },
  voice: { window: [2.75, 3.05, 3.5, 3.72], rest: 3.3 },
  type: { window: [4.15, 4.4, 5.35, 5.55], rest: 5.34 },
  speak: { window: [5.55, 5.75, 6.85, 7.05], rest: 6.84 },
  download: { window: [7.65, 7.95, 98, 99], rest: FILM_END },
};

/** Opacity of a scene's caption at `s`. */
export function captionOpacity(id: SceneId, s: number): number {
  const [a, b, c, d] = SCENES[id].window;
  return ramp(s, a, b) * (1 - ramp(s, c, d));
}

// Pose of the lines: 0 parrot, 1 recording, 2 rings, 3 ruled paper, 4 parrot again.
// The table is flat where people read and steep in between.
const POSES: readonly (readonly [number, number])[] = [
  [0.25, 0],
  [1.1, 1],
  [2.1, 1],
  [2.95, 2],
  [3.6, 2],
  [4.4, 3],
  [6.95, 3],
  [7.9, 4],
];

export function poseAt(s: number): number {
  let [prevS, prevPose] = POSES[0] as readonly [number, number];
  if (s <= prevS) return prevPose;
  for (const [nextS, nextPose] of POSES) {
    if (s < nextS) return lerp(prevPose, nextPose, (s - prevS) / (nextS - prevS));
    [prevS, prevPose] = [nextS, nextPose];
  }
  return prevPose;
}

/** How much of the sample has been recorded, 0 to 1. */
export const recordedAt = (s: number) => clamp01((s - 1.05) / 0.85);
/** How much of the sentence has been typed, 0 to 1. */
export const typedAt = (s: number) => clamp01((s - 4.4) / 0.85);
/** How much of the sentence has been spoken, 0 to 1. */
export const spokenAt = (s: number) => clamp01((s - 5.6) / 1.2);
