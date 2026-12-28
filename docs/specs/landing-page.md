# Landing Page

The public page in [`site/`](../../site/), published at <https://guilhermeeng99.github.io/parrot/>. It tells what Parrot does as one scroll-driven drawing, then gives the practical facts. It has no backend, no tracking and no request to a third party.

The scroll mechanics start from the "Ambrel" design of the MIT-licensed [MotionSites Claude skill](https://github.com/Motionsites-AI/claude-skill) (one pinned stage, a set of strands that changes shape, everything driven by one eased scroll value). The drawing, palette, words and code are Parrot's own.

Related specs: [design-system.md](./design-system.md) (tokens), [voice-cloning.md](./voice-cloning.md) and [synthesis.md](./synthesis.md) (the facts the page states).

---

## The story

One set of 72 lines plays every scene. White is the person's voice, yellow is what Parrot says.

| Scene | What the lines do | What the page says |
|---|---|---|
| `hero` | Draw the parrot from the logo, with a voice coming out of its beak | Clone a voice. Make it speak. |
| `sample` | Collapse into one line, which records a waveform from left to right | Give it a few seconds. |
| `voice` | Roll up into closed rings that keep the same waveform, turning yellow | Keep the voice. |
| `type` | Unroll into ruled paper, where a sentence is typed | Type anything. |
| `speak` | Each word gives way to its own sound wave | Hear it back. |
| `download` | Draw the parrot again, now next to the download button | Download Parrot. |

## Business Rules

1. **Native scroll.** Nothing intercepts the wheel, trackpad or touch. The drawing follows the scroll position, so scrolling back plays it in reverse.
2. **All text is real HTML**, present without JavaScript and readable by a screen reader. The canvas is decorative (`aria-hidden`).
3. **Three layouts, one markup.** `html.motion`: pinned stage. `html.js` without `motion` (reduced motion, or a window too short for a caption to fit): each scene is its own still screen, drawn once, as tall as its text needs. No JavaScript: plain stacked text with a still SVG of the parrot.
4. **Failsafe.** If the story does not start within 4 s, or throws, the page falls back to the no-JavaScript layout.
5. **The drawing settles.** Ambient movement fades out about 4 s after the last scroll or pointer move, and drawing stops while the stage is off-screen or the tab is hidden.
6. **No glow, blur, gradient or glass.** Crisp lines and flat colour from the `@theme` tokens. Yellow is never a text colour.
7. **Facts only.** Every claim must be true in the other specs. The sentence being typed is an example, not a testimonial.
8. **Fonts are self-hosted**, so opening the page contacts no third party.

## Edge Cases

- `#download` points at a scene inside the pinned stage: a click, a first load or a history move with that hash scrolls to the scene's place in the story.
- Keyboard focus on a link of a scene that is not showing scrolls to that scene.
- Rotating a phone, zooming or resizing keeps the reader in the same scene, and swaps between the pinned and the still layout when the captions stop or start to fit.
- Windows contrast themes: the lines take the theme's own colours, and the typed sentence is only painted during its scenes.
- Resizing or a late font load measures the typed sentence again, since the ruled lines sit under its real line breaks.

## Data

`site/src/story/parrot-rows.ts` and `site/public/parrot-lines.svg` are generated from `site/public/parrot.png` by `site/scripts/engrave.mjs`. Regenerate them only when the logo changes.
