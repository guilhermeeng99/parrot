// What the story reads from the page: its elements, the space the captions leave, the colours.
import type { Box, TextLine } from "./geometry.ts";
import type { Sentence } from "./sentence.ts";
import { type Moment } from "./strands.ts";
import { poseAt, recordedAt, type SceneId, spokenAt } from "./timeline.ts";

/** Air kept between a caption and the edge of the screen when deciding whether it fits. */
const EDGE = 12;
/** Side by side or stacked: the same query story.css uses, so the two can never disagree. */
const SIDE_BY_SIDE = "(width >= 640px) and (min-aspect-ratio: 21/20)";

/** Where the reader is: in a scene, or, once the story scrolls away, where its end sits on screen. */
export interface Place {
  scene: SceneId;
  end: number | undefined;
}

export interface Brush {
  ctx: CanvasRenderingContext2D;
  white: string;
  yellow: string;
}

export function find<T extends HTMLElement>(selector: string): T {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Landing page: ${selector} is missing`);
  return el;
}

export const sceneEl = (id: SceneId) => find(`[data-scene="${id}"]`);
export const captionEl = (id: SceneId) => find(`[data-scene="${id}"] .caption`);
export const sceneEls = () => [...document.querySelectorAll<HTMLElement>("[data-scene]")];
export const sceneId = (el: HTMLElement) => el.dataset["scene"] as SceneId;
export const headerHeight = () => find(".site-header").offsetHeight;

/** Where the end of the story sits, in px from the top, if it has scrolled above `line`. */
export function readEnd(line: number): number | undefined {
  const { bottom } = find("#film").getBoundingClientRect();
  return bottom < line - 1 ? bottom : undefined;
}

/** Puts the end of the story back where it was after its height changed. */
export function restoreEnd(end: number): void {
  const { bottom } = find("#film").getBoundingClientRect();
  window.scrollBy({ top: bottom - end, behavior: "instant" });
}

export function brushFor(canvas: HTMLCanvasElement): Brush {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Landing page: no 2D canvas");
  // Windows contrast themes choose the page's background, so the lines take their colours too.
  if (matchMedia("(forced-colors: active)").matches) return { ctx, white: "CanvasText", yellow: "LinkText" };
  const css = getComputedStyle(document.documentElement);
  return { ctx, white: css.getPropertyValue("--color-cloud-whisper"), yellow: css.getPropertyValue("--color-button-yellow") };
}

/** Sizes the canvas in device pixels. This clears it: draw again right after. */
export function fitCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/** Measures what the captions leave free, so text and drawing never share a spot. */
export function readBox(el: HTMLElement): Box {
  const [hero, sample, voice, download] = [captionEl("hero"), captionEl("sample"), captionEl("voice"), captionEl("download")];
  const heading = find('[data-scene="download"] h2');
  const below = find(".below-voice");
  return {
    width: el.clientWidth,
    height: el.clientHeight,
    header: headerHeight(),
    stacked: !matchMedia(SIDE_BY_SIDE).matches,
    room: {
      heroTop: hero.offsetTop,
      sampleBottom: sample.offsetTop + sample.offsetHeight,
      voiceTop: voice.offsetTop,
      downloadTop: download.offsetTop,
      downloadGap: download.offsetTop + (heading.offsetTop + heading.offsetHeight + below.offsetTop) / 2,
    },
  };
}

/** Finds the lines of the typed sentence, kept clear of both captions that share the screen with it. */
export function readLines(sentence: Sentence, origin: HTMLElement): TextLine[] {
  sceneEl("type").style.setProperty("--speak-height", `${captionEl("speak").offsetHeight}px`);
  return sentence.measure(origin);
}

/** Whether every caption fits on one screen. If not, pinning would cut text nobody could reach. */
export function captionsFit(screen: number): boolean {
  const free = screen - headerHeight() - EDGE * 2;
  const shared = Math.max(captionEl("type").offsetHeight, captionEl("speak").offsetHeight) + find("#sentence").offsetHeight;
  return shared <= free && sceneEls().every((el) => captionEl(sceneId(el)).offsetHeight <= free);
}

export function momentAt(s: number, rest: Partial<Moment> = {}): Moment {
  return {
    pose: poseAt(s),
    recorded: recordedAt(s),
    spoken: spokenAt(s),
    time: 0,
    life: 0,
    intro: 1,
    pointer: { x: 0, y: 0, energy: 0 },
    ...rest,
  };
}
