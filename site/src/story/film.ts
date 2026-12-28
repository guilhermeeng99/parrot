// The moving version: one pinned stage, one eased scroll value that drives the lines, the captions
// and the typed sentence. See docs/specs/landing-page.md.
import { buildGeometry, type Geometry } from "./geometry.ts";
import {
  brushFor,
  find,
  fitCanvas,
  momentAt,
  type Place,
  readBox,
  readLines,
  readEnd,
  restoreEnd,
  sceneEls,
  sceneId,
} from "./page.ts";
import type { Sentence } from "./sentence.ts";
import { drawPlayhead, drawStrands } from "./strands.ts";
import { captionOpacity, clamp01, FILM_END, SCENES, type SceneId, spokenAt, typedAt } from "./timeline.ts";

const FOLLOW_MS = 120;
const LIFE_MS = 400;
const AWAKE_MS = 2000;
const INTRO_MS = 1300;

export class Film {
  private readonly track = find("#film");
  private readonly stage = find("#stage");
  private readonly canvas = find<HTMLCanvasElement>("#strands");
  private readonly brush = brushFor(this.canvas);
  private readonly scenes = sceneEls();
  private readonly pointer = { x: 0, y: 0, energy: 0 };
  private geometry: Geometry;
  private s = 0;
  private time = 0;
  private life = 1;
  private intro = 0;
  private last = 0;
  private activeAt = performance.now();
  private raf = 0;
  private visible = true;
  private ratio = window.devicePixelRatio;
  /** Screens scrolled into the film, and where its end sits once it scrolls away: a resize restores them. */
  private kept: { s: number; end: number | undefined } = { s: 0, end: undefined };
  private readonly off = new AbortController();
  private readonly observers: { disconnect(): void }[] = [];

  /** `first`: the page has just opened, so a hash in the address still says where to go. */
  constructor(
    private readonly sentence: Sentence,
    first: boolean,
  ) {
    this.track.style.setProperty("--film-end", String(FILM_END));
    this.geometry = this.measure();
    this.remember();
    this.s = this.kept.s;
    if (this.s > 0) this.intro = 1;
    this.listen();
    this.followHash(first);
    // Now, not on the first frame: a tab opened in the background gets no frames at all.
    this.render();
    this.wake();
  }

  private measure(): Geometry {
    const box = readBox(this.stage);
    fitCanvas(this.canvas, this.brush.ctx, box.width, box.height);
    return buildGeometry(box, readLines(this.sentence, this.stage));
  }

  private goal(): number {
    return Math.min(FILM_END, Math.max(0, -this.track.getBoundingClientRect().top / Math.max(1, this.stage.clientHeight)));
  }

  /** Notes where the reader is, unless the window has just changed and nothing is measured yet. */
  private remember(): void {
    if (this.stage.clientHeight !== this.geometry.height) return;
    this.kept = { s: this.goal(), end: readEnd(this.stage.clientHeight) };
  }

  /** Measures again and keeps the reader where they were: a screen of scroll has a new length. */
  refresh(): void {
    const { s, end } = this.kept;
    const moved = this.stage.clientHeight !== this.geometry.height;
    this.ratio = window.devicePixelRatio;
    this.geometry = this.measure();
    if (moved && s > 0) {
      if (end !== undefined) restoreEnd(end);
      else this.scrollToScreen(s, "instant");
      this.s = this.goal();
    }
    this.remember();
    // In the same frame: resizing the canvas has just wiped it.
    this.render();
    this.wake();
  }

  private listen(): void {
    const { signal } = this.off;
    const passive = { passive: true, signal };
    const onResize = new ResizeObserver(() => this.refresh());
    onResize.observe(this.stage);
    const onView = new IntersectionObserver(([entry]) => {
      const visible = entry?.isIntersecting ?? true;
      // Back from below: start at the scene that belongs here instead of racing through the others.
      if (visible && !this.visible) this.s = this.goal();
      this.visible = visible;
      this.wake();
    });
    onView.observe(this.stage);
    this.observers.push(onResize, onView);
    const onScroll = () => {
      this.remember();
      this.wake();
    };
    window.addEventListener("scroll", onScroll, passive);
    document.addEventListener("visibilitychange", () => this.wake(), { signal });
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      this.stage.addEventListener("pointermove", (e) => this.touch(e), passive);
    }
    document.addEventListener("click", (e) => this.followLink(e), { signal });
    this.stage.addEventListener("focusin", (e) => this.showFocused(e), { signal });
  }

  place(): Place {
    const begun = this.scenes.map(sceneId).filter((id) => SCENES[id].window[0] <= this.kept.s);
    return { scene: begun[begun.length - 1] ?? "hero", end: this.kept.end };
  }

  stop(): void {
    this.off.abort();
    for (const observer of this.observers) observer.disconnect();
    cancelAnimationFrame(this.raf);
    this.sentence.render(1, 0);
  }

  private touch(e: PointerEvent): void {
    const speed = Math.hypot(e.movementX, e.movementY);
    this.pointer.x = e.clientX;
    this.pointer.y = e.clientY - this.stage.getBoundingClientRect().top;
    this.pointer.energy = Math.min(1, this.pointer.energy + speed / 160);
    this.wake();
  }

  /** `#download` and `#top` live inside the pinned stage, so their place is a scroll position. */
  private sceneFor(hash: string): SceneId | undefined {
    return hash === "#download" ? "download" : hash === "#top" ? "hero" : undefined;
  }

  goTo(id: SceneId, behavior: ScrollBehavior = "instant"): void {
    this.scrollToScreen(SCENES[id].rest, behavior);
    // A jump lands on the finished scene instead of racing through the ones in between.
    if (behavior === "instant") this.s = this.goal();
  }

  private scrollToScreen(s: number, behavior: ScrollBehavior): void {
    const top = window.scrollY + this.track.getBoundingClientRect().top;
    window.scrollTo({ top: top + s * this.stage.clientHeight, behavior });
  }

  private followLink(e: MouseEvent): void {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest?.("a[href^='#']");
    const hash = link?.getAttribute("href") ?? "";
    const id = this.sceneFor(hash);
    if (!id) return;
    e.preventDefault();
    if (location.hash !== hash) history.pushState(null, "", hash);
    this.goTo(id, "smooth");
    find(`[data-scene="${id}"] :is(h1, h2)`).focus({ preventScroll: true });
  }

  private followHash(first: boolean): void {
    const jump = () => {
      const id = this.sceneFor(location.hash);
      if (id) this.goTo(id, "instant");
    };
    window.addEventListener("hashchange", jump, { signal: this.off.signal });
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    // On a reload or a step back the browser already restores the reader's own position.
    if (first && entry?.type === "navigate" && location.hash) requestAnimationFrame(jump);
  }

  private showFocused(e: FocusEvent): void {
    const target = e.target as HTMLElement;
    const scene = target.closest<HTMLElement>("[data-scene]");
    if (!scene || !target.matches("a:focus-visible")) return;
    if (captionOpacity(sceneId(scene), this.goal()) < 0.9) this.goTo(sceneId(scene), "instant");
  }

  private wake(): void {
    this.activeAt = performance.now();
    // Moved to a screen with another pixel density: same size, but the lines would blur.
    if (this.ratio !== window.devicePixelRatio) this.refresh();
    if (this.raf || !this.visible || document.hidden) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame((now) => this.frame(now));
  }

  private frame(now: number): void {
    const dt = Math.min(50, Math.max(0, now - this.last));
    this.last = now;
    const goal = this.goal();
    this.s += (goal - this.s) * (1 - Math.exp(-dt / FOLLOW_MS));
    if (Math.abs(goal - this.s) < 0.0005) this.s = goal;
    const awake = now - this.activeAt < AWAKE_MS ? 1 : 0;
    this.life += (awake - this.life) * (1 - Math.exp(-dt / LIFE_MS));
    this.intro = clamp01(this.intro + dt / INTRO_MS);
    this.pointer.energy *= Math.exp(-dt / 500);
    this.time += dt / 1000;
    this.render();
    const settled = this.s === goal && this.life < 0.005 && this.intro === 1;
    const rest = settled || !this.visible || document.hidden;
    this.raf = rest ? 0 : requestAnimationFrame((next) => this.frame(next));
  }

  private render(): void {
    const { s, time, life, intro, pointer } = this;
    const moment = momentAt(s, { time, life, intro, pointer });
    drawStrands(this.brush.ctx, this.geometry, moment, this.brush);
    drawPlayhead(this.brush.ctx, this.geometry, moment, this.brush.white);
    this.sentence.render(typedAt(s), spokenAt(s));
    for (const el of this.scenes) {
      const id = sceneId(el);
      const shown = captionOpacity(id, s);
      const leaving = s > SCENES[id].window[2] ? -1 : 1;
      el.style.setProperty("--shown", shown.toFixed(3));
      el.style.setProperty("--shift", `${((1 - shown) * 32 * leaving).toFixed(1)}px`);
      el.classList.toggle("is-shown", shown > 0.5);
    }
  }
}
