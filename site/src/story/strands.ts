// Draws the 72 lines for one moment of the story. Flat fills only: no glow, no blur.
import { BEAK_ROW, BIRD_SAMPLES, type Bird, type Geometry, SAMPLES, STRANDS, VOICE_GATHER } from "./geometry.ts";
import { clamp01, lerp, ramp } from "./timeline.ts";

export interface Moment {
  pose: number;
  recorded: number;
  spoken: number;
  /** Seconds, for the ambient movement; `life` (0..1) is how much of it is left. */
  time: number;
  life: number;
  /** 0..1, the first drawing of the parrot on load. */
  intro: number;
  pointer: { x: number; y: number; energy: number };
}

const TAU = Math.PI * 2;
/** How far the first and last strands are apart during a morph, as a share of it. */
const STAGGER = 0.45;
const PLUCK_RADIUS = 130;
/** Thinner than this, browsers draw a line as stray dashes. Half thickness, px. */
const THINNEST = 0.14;

// One strand's worth of scratch space, reused for every strand of every frame.
const px = new Float32Array(SAMPLES);
const py = new Float32Array(SAMPLES);
const white = new Float32Array(SAMPLES);
const yellow = new Float32Array(SAMPLES);

const staggered = (k: number, order: number) => ramp(k * (1 + STAGGER) - order * STAGGER, 0, 1);

/** The strand as a recording, a ring or a ruled line: one line whose curvature changes. */
function placeLine(g: Geometry, m: Moment, i: number): void {
  const order = i / (STRANDS - 1);
  const place = order * 2 - 1;
  const toRing = staggered(clamp01(m.pose - 1), order);
  const toPage = staggered(clamp01(m.pose - 2), order);
  const bend = Math.max(1e-6, toRing * (1 - toPage));
  const radius = lerp(g.rings.outer, g.rings.inner, order);
  const straight = toPage > 0 ? g.width : g.sample.length;
  const length = lerp(straight, TAU * radius, bend);
  const cx = lerp(toPage > 0 ? g.width / 2 : g.sample.cx, g.rings.cx, bend);
  const flatY = toPage > 0 ? (g.page.rule[i] ?? 0) : g.sample.cy;
  const cy = lerp(flatY, g.rings.cy, bend) - radius * bend;
  const arc = length / (TAU * bend);
  const weight = toPage > 0 ? 0 : lerp(place * g.sample.height, radius * 0.17, toRing);
  const ringWeight = toPage > 0 ? radius * 0.17 * (1 - toPage) : 0;
  const wave = g.page.waves[g.page.line[i] ?? -1];
  const ringYellow = ramp(m.pose, 1.35 + (1 - order) * 0.4, 1.6 + (1 - order) * 0.4) * (1 - toPage);

  for (let j = 0; j < SAMPLES; j++) {
    const u = j / (SAMPLES - 1);
    const theta = TAU * bend * (u - 0.5);
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const heard = ramp(m.recorded * 1.04 - u, 0, 0.03);
    const shimmer = 1 + 0.14 * m.life * Math.sin(u * 46 - m.time * 5 + place * 2);
    let out = (g.sample.loud[j] ?? 0) * heard * (weight + ringWeight) * shimmer;
    let voiced = ringYellow;
    if (wave && toPage > 0) {
      const said = ramp(m.spoken * 1.08, wave.when[j] ?? 0, (wave.when[j] ?? 0) + 0.05) * toPage;
      const loud = (wave.loud[j] ?? 0) * said;
      out += said * wave.lift + loud * (g.page.place[i] ?? 0) * wave.height * shimmer;
      voiced = Math.max(voiced, said);
    }
    px[j] = cx + arc * sin + out * sin;
    // 1 - cos, written so it keeps its precision when the line is almost straight.
    py[j] = cy + arc * 2 * Math.sin(theta / 2) ** 2 - out * cos;
    const thick = g.hairline * lerp(0.75, 1, Math.max(heard, toPage));
    white[j] = thick * (1 - voiced);
    yellow[j] = thick * voiced;
  }
}

/** Blends the strand towards the parrot drawing: `k` 0 leaves it alone, 1 is all parrot. */
function placeBird(bird: Bird, m: Moment, i: number, k: number): void {
  const place = bird.place[i] ?? 0;
  const rowY = bird.y[i] ?? 0;
  const drawn = m.intro * (1.35 + STAGGER) - (i / STRANDS) * STAGGER;
  for (let j = 0; j < SAMPLES; j++) {
    const loud = bird.loud[j] ?? 0;
    const beat = 0.62 + 0.38 * Math.sin(j * 0.21 - m.time * 4.2) * m.life;
    const ripple = Math.sin(j * 0.09 + i * 0.35 - m.time * 2.4) * m.life * 0.9;
    const voiceY = bird.beakY + place * loud * bird.voiceHeight * beat;
    // Strands with no part in the voice just run on, so a morph never shows a corner.
    const gathered = place === 0 && i !== BEAK_ROW ? 0 : ramp(j, BIRD_SAMPLES, BIRD_SAMPLES + VOICE_GATHER);
    const y = lerp(rowY + ripple, voiceY, gathered);
    const shown = ramp(drawn - j / SAMPLES, 0, 0.12) * k;
    px[j] = lerp(px[j] ?? 0, bird.x[j] ?? 0, k);
    py[j] = lerp(py[j] ?? 0, y, k);
    white[j] = (white[j] ?? 0) * (1 - k) + (bird.white[i * SAMPLES + j] ?? 0) * shown;
    yellow[j] = (yellow[j] ?? 0) * (1 - k) + (bird.yellow[i * SAMPLES + j] ?? 0) * shown;
  }
}

/** The lines answer to the pointer like strings being plucked. */
function pluck(m: Moment): void {
  if (m.pointer.energy < 0.01) return;
  for (let j = 0; j < SAMPLES; j++) {
    const d = Math.hypot((px[j] ?? 0) - m.pointer.x, (py[j] ?? 0) - m.pointer.y);
    if (d > PLUCK_RADIUS * 2) continue;
    py[j] = (py[j] ?? 0) + Math.exp(-((d / PLUCK_RADIUS) ** 2)) * Math.sin(d * 0.07 - m.time * 16) * m.pointer.energy * 7;
  }
}

/** Fills the strand as ribbons of changing thickness, one per visible stretch. */
function fillStrand(ctx: CanvasRenderingContext2D, half: Float32Array): void {
  for (let j = 0; j < SAMPLES; j++) {
    if ((half[j] ?? 0) < THINNEST) continue;
    const from = Math.max(0, j - 1);
    while (j < SAMPLES && (half[j] ?? 0) >= THINNEST) j++;
    ribbon(ctx, half, from, Math.min(SAMPLES - 1, j));
  }
}

function ribbon(ctx: CanvasRenderingContext2D, half: Float32Array, from: number, to: number): void {
  const edge = (j: number, side: number) => {
    const a = Math.max(0, j - 1);
    const b = Math.min(SAMPLES - 1, j + 1);
    const dx = (px[b] ?? 0) - (px[a] ?? 0);
    const dy = (py[b] ?? 0) - (py[a] ?? 0);
    const k = ((half[j] ?? 0) * side) / (Math.hypot(dx, dy) || 1);
    ctx.lineTo((px[j] ?? 0) - dy * k, (py[j] ?? 0) + dx * k);
  };
  ctx.beginPath();
  for (let j = from; j <= to; j++) edge(j, 1);
  for (let j = to; j >= from; j--) edge(j, -1);
  ctx.fill();
}

export function drawStrands(ctx: CanvasRenderingContext2D, g: Geometry, m: Moment, colors: { white: string; yellow: string }): void {
  ctx.clearRect(0, 0, g.width, g.height);
  for (let i = 0; i < STRANDS; i++) {
    const order = i / (STRANDS - 1);
    const hero = 1 - staggered(clamp01(m.pose), Math.abs(order * 2 - 1));
    const download = staggered(clamp01(m.pose - 3), order);
    if (hero < 1 && download < 1) placeLine(g, m, i);
    if (hero > 0) placeBird(g.birds.hero, m, i, hero);
    if (download > 0) placeBird(g.birds.download, { ...m, intro: 1 }, i, download);
    pluck(m);
    ctx.fillStyle = colors.white;
    fillStrand(ctx, white);
    ctx.fillStyle = colors.yellow;
    fillStrand(ctx, yellow);
  }
}

/** The recording head, while the sample is being taken. */
export function drawPlayhead(ctx: CanvasRenderingContext2D, g: Geometry, m: Moment, color: string): void {
  const shown = ramp(m.recorded, 0, 0.04) * (1 - ramp(m.recorded, 0.96, 1)) * (1 - clamp01(m.pose - 1));
  if (shown <= 0) return;
  const { cx, cy, length, height } = g.sample;
  const half = height * 1.12 * shown;
  ctx.fillStyle = color;
  ctx.fillRect(cx + (Math.min(1, m.recorded * 1.04) - 0.5) * length - 1, cy - half, 2, half * 2);
}
