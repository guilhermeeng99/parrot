// The still version: every scene is a screen of its own, drawn once at its best moment.
// For reduced motion, and for windows too short to pin the story without cutting its text.
import { buildGeometry } from "./geometry.ts";
import {
  type Brush,
  brushFor,
  fitCanvas,
  momentAt,
  type Place,
  readBox,
  readLines,
  readEnd,
  sceneEl,
  sceneEls,
  sceneId,
} from "./page.ts";
import type { Sentence } from "./sentence.ts";
import { drawStrands } from "./strands.ts";
import { SCENES, type SceneId } from "./timeline.ts";

interface Still {
  el: HTMLElement;
  canvas: HTMLCanvasElement;
  brush: Brush;
}

export class Stills {
  private readonly stills: Still[];
  private readonly observer: ResizeObserver;
  private readonly off = new AbortController();
  /** Noted while scrolling: once the window has changed, the scroll position means another scene. */
  private kept: Place = { scene: "hero", end: undefined };

  constructor(private readonly sentence: Sentence) {
    this.stills = sceneEls().map((el) => {
      const canvas = document.createElement("canvas");
      canvas.ariaHidden = "true";
      el.prepend(canvas);
      return { el, canvas, brush: brushFor(canvas) };
    });
    this.refresh();
    this.observer = new ResizeObserver(() => this.refresh());
    this.observer.observe(sceneEl("type"));
    window.addEventListener("scroll", () => this.remember(), { passive: true, signal: this.off.signal });
    this.remember();
  }

  place(): Place {
    return this.kept;
  }

  /** Notes the scene that fills most of the screen. */
  private remember(): void {
    const middle = window.innerHeight / 2;
    const still = this.stills.find(({ el }) => el.getBoundingClientRect().bottom > middle);
    this.kept = { scene: still ? sceneId(still.el) : "download", end: readEnd(middle) };
  }

  goTo(id: SceneId): void {
    sceneEl(id).scrollIntoView({ behavior: "instant" });
  }

  refresh(): void {
    this.sentence.render(1, 0);
    const lines = readLines(this.sentence, sceneEl("type"));
    // The sound waves sit where the typed lines were, so both screens must be equally tall.
    sceneEl("speak").style.minHeight = `${sceneEl("type").offsetHeight}px`;
    for (const { el, canvas, brush } of this.stills) {
      const box = readBox(el);
      fitCanvas(canvas, brush.ctx, box.width, box.height);
      drawStrands(brush.ctx, buildGeometry(box, lines), momentAt(SCENES[sceneId(el)].rest), brush);
    }
  }

  stop(): void {
    this.off.abort();
    this.observer.disconnect();
    sceneEl("speak").style.minHeight = "";
    for (const { canvas } of this.stills) canvas.remove();
  }
}
