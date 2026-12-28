// The sentence that is typed and then spoken. It stays one readable string for screen readers;
// what moves is a copy split into words and letters.
import type { TextLine } from "./geometry.ts";
import { ramp } from "./timeline.ts";

interface Letter {
  el: HTMLElement;
  /** Caret position after this letter, relative to the sentence. */
  x: number;
  y: number;
}
interface SplitWord {
  el: HTMLElement;
  from: number;
  to: number;
}

export interface Sentence {
  /** Reads where each word landed, relative to `origin` (the box the canvas covers). */
  measure(origin: HTMLElement): TextLine[];
  render(typed: number, spoken: number): void;
}

// Poppins: how far the ruled line and the middle of the letters sit from a line's top, in em.
const RULE_BELOW_BASELINE = 0.14;
const MIDDLE_ABOVE_BASELINE = 0.27;
const BASELINE_FROM_MIDDLE = 0.35;

function span(className: string, text = ""): HTMLElement {
  const el = document.createElement("span");
  el.className = className;
  el.textContent = text;
  return el;
}

export function splitSentence(root: HTMLElement): Sentence {
  const text = root.textContent?.trim() ?? "";
  const copy = span("sentence-copy");
  const caret = span("caret");
  const words: SplitWord[] = [];
  const letters: Letter[] = [];
  let at = 0;
  copy.ariaHidden = "true";
  for (const part of text.split(/\s+/)) {
    const el = span("word");
    for (const char of part) {
      const letter = span("letter", char);
      el.append(letter);
      letters.push({ el: letter, x: 0, y: 0 });
    }
    words.push({ el, from: at / text.length, to: (at + part.length) / text.length });
    at += part.length + 1;
    copy.append(el, " ");
  }
  copy.append(caret);
  root.replaceChildren(span("sr-only", text), copy);

  return {
    measure: (origin) => measure(origin, copy, words, letters),
    render: (typed, spoken) => {
      // Contrast themes paint a box behind any text, even see-through text: take it off the page.
      copy.style.visibility = typed > 0 && spoken < 1 ? "visible" : "hidden";
      render(typed, spoken, words, letters, caret);
    },
  };
}

function measure(origin: HTMLElement, copy: HTMLElement, words: SplitWord[], letters: Letter[]): TextLine[] {
  const base = origin.getBoundingClientRect();
  const own = copy.getBoundingClientRect();
  const em = Number.parseFloat(getComputedStyle(copy).fontSize);
  const lines = new Map<number, TextLine>();
  for (const { el, from, to } of words) {
    const box = el.getBoundingClientRect();
    const baseline = box.top - base.top + box.height / 2 + BASELINE_FROM_MIDDLE * em;
    const key = Math.round(box.top);
    const line = lines.get(key) ?? { rule: baseline + RULE_BELOW_BASELINE * em, middle: baseline - MIDDLE_ABOVE_BASELINE * em, words: [] };
    line.words.push({ start: box.left - base.left, end: box.right - base.left, from, to });
    lines.set(key, line);
  }
  for (const letter of letters) {
    const box = letter.el.getBoundingClientRect();
    letter.x = box.right - own.left;
    letter.y = box.top - own.top + box.height / 2;
  }
  return [...lines.values()];
}

function render(typed: number, spoken: number, words: SplitWord[], letters: Letter[], caret: HTMLElement): void {
  const count = Math.round(typed * letters.length);
  letters.forEach((letter, i) => {
    letter.el.style.opacity = i < count ? "1" : "0";
  });
  for (const word of words) {
    const middle = (word.from + word.to) / 2;
    word.el.style.opacity = (1 - ramp(spoken * 1.08, middle - 0.03, middle + 0.05)).toFixed(3);
  }
  const last = letters[Math.max(0, count - 1)];
  caret.style.opacity = count > 0 && spoken === 0 ? "1" : "0";
  if (last) caret.style.transform = `translate(${last.x}px, ${last.y}px)`;
}
