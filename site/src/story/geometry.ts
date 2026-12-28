// Everything about the drawing that only changes when the window does: where the parrot sits,
// how big the rings are, which line of the sentence each strand lies under.
import { PARROT_ASPECT, PARROT_ROWS } from "./parrot-rows.ts";
import { clamp01, lerp, ramp } from "./timeline.ts";
import { loudness, SAMPLE_PHRASE, SAMPLE_TYPICAL, type Word } from "./voice.ts";

export const STRANDS = PARROT_ROWS.length;
export const SAMPLES = 260;
/** Samples spent on the parrot itself; the rest draw the voice leaving its beak. */
export const BIRD_SAMPLES = 200;
/** Samples the strands take, unseen, to gather from the beak's edge into one point. */
export const VOICE_GATHER = 8;
/** The strand that leaves from the middle of the beak, and how many follow it on each side. */
export const BEAK_ROW = 38;
const VOICE_REACH = 11;

export interface Bird {
  x: Float32Array;
  y: Float32Array;
  /** Half thickness in px of the white and of the yellow line, strand by strand. */
  white: Float32Array;
  yellow: Float32Array;
  /** Loudness of the voice leaving the beak, and each strand's place in it (-1..1, 0 = none). */
  loud: Float32Array;
  place: Float32Array;
  beakY: number;
  voiceHeight: number;
}

export interface TextLine {
  /** Where the ruled line sits and where the sound of this line is centred. */
  rule: number;
  middle: number;
  words: (Word & { from: number; to: number })[];
}

export interface Page {
  /** Per strand: its ruled line, its place inside that line's wave, and the wave it belongs to. */
  rule: Float32Array;
  place: Float32Array;
  line: Int16Array;
  waves: { loud: Float32Array; when: Float32Array; lift: number; height: number }[];
}

export interface Geometry {
  width: number;
  height: number;
  hairline: number;
  birds: { hero: Bird; download: Bird };
  sample: { cx: number; cy: number; length: number; height: number; loud: Float32Array };
  rings: { cx: number; cy: number; inner: number; outer: number };
  page: Page;
}

export interface Box {
  width: number;
  height: number;
  /** Height the fixed header covers. */
  header: number;
  /** Text above or below the drawing, instead of beside it. */
  stacked: boolean;
  /** What the captions leave free, in px from the top: see `readBox` in page.ts. */
  room: { heroTop: number; sampleBottom: number; voiceTop: number; downloadTop: number; downloadGap: number };
}

const MARGIN = 20;
/** Height of the beak's middle inside the parrot, 0 = top. */
const BEAK_AT = (BEAK_ROW + 0.5) / STRANDS;

function inkOf(strand: number, sample: number, wanted: 0 | 2): number {
  // Coverage of this sample's little cell, so edges stay smooth at any size.
  const cell = 1000 / (BIRD_SAMPLES - 1);
  const from = sample * cell - cell / 2;
  let ink = 0;
  for (const [kind, start, end] of PARROT_ROWS[strand] ?? []) {
    if ((kind === 2) !== (wanted === 2)) continue;
    const covered = Math.max(0, Math.min(end, from + cell) - Math.max(start, from)) / cell;
    ink += covered * (kind === 1 ? 0.42 : 1);
  }
  return Math.min(1, ink);
}

function buildBird(left: number, top: number, height: number, edge: number, voiceHeight: number): Bird {
  const width = height * PARROT_ASPECT;
  const pitch = height / STRANDS;
  const start = left + width;
  // A fixed distance: the voice must start at the beak however far away the edge is.
  const gathered = start + pitch * 2.6;
  const bird: Bird = {
    x: new Float32Array(SAMPLES),
    y: new Float32Array(STRANDS),
    white: new Float32Array(STRANDS * SAMPLES),
    yellow: new Float32Array(STRANDS * SAMPLES),
    loud: new Float32Array(SAMPLES),
    place: new Float32Array(STRANDS),
    beakY: top + (BEAK_ROW + 0.5) * pitch,
    voiceHeight,
  };
  for (let j = 0; j < SAMPLES; j++) {
    const first = j - BIRD_SAMPLES;
    const v = (first - VOICE_GATHER) / (SAMPLES - 1 - BIRD_SAMPLES - VOICE_GATHER);
    if (first < 0) bird.x[j] = left + (j / (BIRD_SAMPLES - 1)) * width;
    else bird.x[j] = v < 0 ? lerp(start, gathered, first / VOICE_GATHER) : lerp(gathered, edge, v);
    bird.loud[j] = v <= 0 ? 0 : (0.3 + 0.7 * Math.sin(v * 9.4) ** 2) * ramp(v, 0, 0.4);
  }
  for (let i = 0; i < STRANDS; i++) {
    const offset = (i - BEAK_ROW) / VOICE_REACH;
    const speaks = Math.abs(offset) <= 1;
    bird.y[i] = top + (i + 0.5) * pitch;
    bird.place[i] = speaks ? offset : 0;
    for (let j = 0; j < SAMPLES; j++) {
      const isVoice = j >= BIRD_SAMPLES;
      const at = i * SAMPLES + j;
      bird.white[at] = isVoice ? 0 : inkOf(i, j, 0) * pitch * 0.39;
      bird.yellow[at] = isVoice ? (speaks && j >= BIRD_SAMPLES + VOICE_GATHER ? 0.6 : 0) : inkOf(i, j, 2) * pitch * 0.39;
    }
  }
  return bird;
}

function buildBirds(box: Box): Geometry["birds"] {
  const { width: w, height: h, header, room } = box;
  const edge = w + 4;
  if (box.stacked) {
    const above = (captionTop: number) => {
      const free = captionTop - header - MARGIN * 1.5;
      const size = Math.max(1, Math.min(free, (w * 0.72) / PARROT_ASPECT));
      return buildBird(w * 0.44 - (size * PARROT_ASPECT) / 2, header + (free - size) / 2 + 8, size, edge, size * 0.1);
    };
    return { hero: above(room.heroTop), download: above(room.downloadTop) };
  }
  const size = Math.min(h * 0.72, (w * 0.42) / PARROT_ASPECT);
  // The last parrot is placed by its beak: its voice runs through the gap under the heading.
  const last = Math.max(1, Math.min(size, (room.downloadGap - header - 8) / BEAK_AT));
  return {
    hero: buildBird(w * 0.71 - (size * PARROT_ASPECT) / 2, h * 0.53 - size / 2, size, edge, size * 0.09),
    download: buildBird(w * 0.25 - (last * PARROT_ASPECT) / 2, room.downloadGap - last * BEAK_AT, last, edge, h * 0.06),
  };
}

function buildSample(box: Box): Geometry["sample"] {
  const { width: w, height: h, room } = box;
  const loud = new Float32Array(SAMPLES);
  for (let j = 0; j < SAMPLES; j++) loud[j] = loudness(SAMPLE_PHRASE, j / (SAMPLES - 1), SAMPLE_TYPICAL);
  const free = h - room.sampleBottom;
  const height = Math.min(free / 2 - MARGIN, h * 0.25, w * 0.4);
  return { cx: w / 2, cy: room.sampleBottom + free * 0.48, length: w * 0.88, height, loud };
}

function buildRings(box: Box): Geometry["rings"] {
  const { width: w, height: h, header, room } = box;
  // The wave pushes the outer ring out by up to a sixth of its radius.
  const free = room.voiceTop - header - MARGIN;
  const outer = box.stacked ? Math.max(1, Math.min(w * 0.41, free / 2.3)) : Math.min(h * 0.37, w * 0.225, (h - header) / 2.4);
  if (box.stacked) return { cx: w / 2, cy: header + free / 2, inner: outer * 0.16, outer };
  return { cx: w * 0.72, cy: header + (h - header) * 0.49, inner: outer * 0.14, outer };
}

/** Shares the strands out: one per empty ruled line, all the others under the sentence. */
function buildPage(box: Box, lines: readonly TextLine[]): Page {
  const page: Page = { rule: new Float32Array(STRANDS), place: new Float32Array(STRANDS), line: new Int16Array(STRANDS).fill(-1), waves: [] };
  const first = lines[0];
  const last = lines.at(-1);
  if (!first || !last) return page;
  const pitch = lines[1] ? lines[1].rule - first.rule : box.height * 0.14;
  const empty = Math.max(0, Math.floor((box.height - 16 - last.rule) / pitch));
  const busy = STRANDS - empty;
  for (let i = 0; i < STRANDS; i++) {
    const slot = Math.min(lines.length - 1, Math.floor((i / busy) * lines.length));
    const line = i < busy ? lines[slot] : undefined;
    const share = busy / lines.length;
    // On whole pixels, so every ruled line comes out equally thick.
    page.rule[i] = Math.round(line ? line.rule : last.rule + pitch * (i - busy + 1)) + 0.5;
    page.place[i] = line ? clamp01((i - slot * share) / (share - 1)) * 2 - 1 : 0;
    page.line[i] = line ? slot : -1;
  }
  page.waves = lines.map((line) => buildWave(box, line, pitch));
  return page;
}

function buildWave(box: Box, line: TextLine, pitch: number): Page["waves"][number] {
  const loud = new Float32Array(SAMPLES);
  const when = new Float32Array(SAMPLES);
  const widths = line.words.reduce((sum, w) => sum + (w.end - w.start), 0);
  const typical = widths / Math.max(1, line.words.length);
  for (let j = 0; j < SAMPLES; j++) {
    const x = (j / (SAMPLES - 1)) * box.width;
    loud[j] = loudness(line.words, x, typical);
    const word = line.words.find((w) => x <= w.end) ?? line.words.at(-1);
    if (word) when[j] = lerp(word.from, word.to, clamp01((x - word.start) / (word.end - word.start)));
  }
  return { loud, when, lift: line.rule - line.middle, height: pitch * 0.46 };
}

export function buildGeometry(box: Box, lines: readonly TextLine[]): Geometry {
  return {
    width: box.width,
    height: box.height,
    hairline: Math.min(0.75, Math.max(0.5, box.width / 2000)),
    birds: buildBirds(box),
    sample: buildSample(box),
    rings: buildRings(box),
    page: buildPage(box, lines),
  };
}
