// The shape of speech: how loud a phrase is at each point. Drawn, not recorded, and always the
// same for the same input, so a resize or a scroll back never changes the wave.
import { clamp01 } from "./timeline.ts";

export interface Word {
  /** Where the word starts and ends, in whatever unit the caller measures with. */
  start: number;
  end: number;
}

const SYLLABLES_PER_WIDTH = 2.6;

/** Steady pseudo-random number in 0..1 for a word's place in the phrase. */
function chance(seed: number): number {
  const x = Math.sin(seed * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Loudness (0..1) of a phrase at `x`: silent between words, one swell per syllable inside them.
 * `typical` is the width of an average word, which sets how many syllables a word gets.
 */
export function loudness(words: readonly Word[], x: number, typical: number): number {
  const index = words.findIndex((w) => x > w.start && x < w.end);
  const word = words[index];
  if (!word) return 0;
  const v = clamp01((x - word.start) / (word.end - word.start));
  const syllables = Math.max(1, Math.round(((word.end - word.start) / typical) * SYLLABLES_PER_WIDTH));
  const attack = Math.sin(Math.PI * v) ** 0.7;
  // Each syllable gets its own accent, applied only to the swell so it never jumps at an edge.
  const accent = 0.45 + 0.55 * chance(index * 7 + Math.floor(v * syllables));
  const swell = 0.35 + 0.65 * Math.abs(Math.sin(Math.PI * syllables * v)) * accent;
  return attack * swell * (0.65 + 0.35 * chance(index + 3));
}

/** The phrase the visitor "records": word edges on a 0..1 line, with natural pauses. */
export const SAMPLE_PHRASE: readonly Word[] = [
  { start: 0.03, end: 0.085 },
  { start: 0.095, end: 0.2 },
  { start: 0.21, end: 0.25 },
  { start: 0.262, end: 0.36 },
  { start: 0.42, end: 0.47 },
  { start: 0.48, end: 0.59 },
  { start: 0.6, end: 0.66 },
  { start: 0.71, end: 0.83 },
  { start: 0.84, end: 0.88 },
  { start: 0.89, end: 0.97 },
];
export const SAMPLE_TYPICAL = 0.085;
