# Parrot: landing site

A static page presenting the app and linking to downloads (GitHub Releases). One set of lines,
drawn on a canvas, tells what Parrot does as you scroll. The rules it follows are in
[docs/specs/landing-page.md](../docs/specs/landing-page.md).

Stack: **Vite + Tailwind v4 + TypeScript**, no framework, no animation library, no backend. It
reuses the app's "Empower" design tokens so the site and the app look like one product.

Standalone (not in the repo's frontend Bun project):

```bash
pnpm install   # run inside site/
pnpm dev       # local preview
pnpm check     # types
pnpm test      # unit tests (Node's own runner, needs Node 22.18 or later)
pnpm build     # static output in dist/
pnpm engrave   # only when the logo changes: redraws the parrot's lines (needs ffmpeg)
```

| Where | What |
|---|---|
| [`index.html`](index.html) | All the words, and the script that picks the layout before the first paint |
| [`src/story/timeline.ts`](src/story/timeline.ts) | When each scene happens, as pure functions of the scroll position |
| [`src/story/geometry.ts`](src/story/geometry.ts) | Where things sit for a given window |
| [`src/story/strands.ts`](src/story/strands.ts) | Draws the lines for one moment |
| [`src/story/sentence.ts`](src/story/sentence.ts) | The sentence that is typed, then spoken |
| [`src/story/film.ts`](src/story/film.ts) | The pinned, moving version: scroll, captions, links |
| [`src/story/stills.ts`](src/story/stills.ts) | The still version, one screen per scene |
| [`src/story/story.ts`](src/story/story.ts) | Picks between the two |

`public/app-*.webp` are screenshots of the app's real interface with example voices.

[`public/old/`](public/old/) is the page as it was before the story (built from `fa73d70`), kept to look
back at: <https://guilhermeeng99.github.io/parrot/old/>. It is finished output with its own CSS and pictures,
so nothing here changes it. No link leads to it and search engines are asked to leave it out.

Deploys to **GitHub Pages** automatically via
[`.github/workflows/deploy-site.yml`](../.github/workflows/deploy-site.yml) on every push to `main`.
