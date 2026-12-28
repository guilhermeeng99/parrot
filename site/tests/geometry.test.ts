import assert from "node:assert/strict";
import { test } from "node:test";
import { BIRD_SAMPLES, type Bird, type Box, buildGeometry, STRANDS, type TextLine, VOICE_GATHER } from "../src/story/geometry.ts";
import { PARROT_ASPECT } from "../src/story/parrot-rows.ts";
import { loudness, SAMPLE_PHRASE, SAMPLE_TYPICAL } from "../src/story/voice.ts";

const HEADER = 64;
const room = (height: number): Box["room"] => ({
  heroTop: height * 0.5,
  sampleBottom: height * 0.35,
  voiceTop: height * 0.75,
  downloadTop: height * 0.52,
  downloadGap: height * 0.5,
});
const boxes: Box[] = [
  [375, 667],
  [390, 844],
  [844, 390],
  [820, 1180],
  [1024, 768],
  [1440, 900],
  [2560, 1300],
].map(([width = 0, height = 0]) => ({ width, height, header: HEADER, stacked: width < 640 || width / height < 1.05, room: room(height) }));
const lines = (count: number): TextLine[] =>
  Array.from({ length: count }, (_, i) => ({ rule: 200 + i * 60, middle: 180 + i * 60, words: [{ start: 24, end: 200, from: 0, to: 1 }] }));

const top = (bird: Bird) => bird.y[0] ?? 0;
const bottom = (bird: Bird) => bird.y[STRANDS - 1] ?? 0;

test("the parrot stays whole and below the header at every size", () => {
  for (const box of boxes) {
    const { hero, download } = buildGeometry(box, lines(2)).birds;
    for (const bird of [hero, download]) {
      const where = `${box.width}x${box.height}`;
      assert.ok(top(bird) >= HEADER || box.height < 500, `${where}: top ${top(bird)}`);
      assert.ok(bottom(bird) <= box.height, `${where}: bottom ${bottom(bird)}`);
      assert.ok((bird.x[0] ?? -1) >= 0, `${where}: left ${bird.x[0]}`);
      assert.ok((bottom(bird) - top(bird)) * PARROT_ASPECT < box.width, where);
    }
  }
});

test("stacked, the parrot ends above the text", () => {
  for (const box of boxes.filter((b) => b.width < b.height)) {
    const { hero, download } = buildGeometry(box, lines(2)).birds;
    assert.ok(bottom(hero) < box.room.heroTop);
    assert.ok(bottom(download) < box.room.downloadTop);
  }
});

test("the voice starts right at the beak, however far the edge is", () => {
  for (const box of boxes) {
    const { hero, download } = buildGeometry(box, lines(2)).birds;
    for (const bird of [hero, download]) {
      const pitch = (bird.y[1] ?? 0) - (bird.y[0] ?? 0);
      const gap = (bird.x[BIRD_SAMPLES + VOICE_GATHER] ?? 0) - (bird.x[BIRD_SAMPLES - 1] ?? 0);
      assert.ok(gap > 0 && gap <= pitch * 3, `${box.width}x${box.height}: ${gap}`);
    }
  }
});

test("every line of the sentence gets strands, whatever its length", () => {
  for (const count of [1, 2, 3, 5, 7]) {
    for (const box of boxes) {
      const { page } = buildGeometry(box, lines(count));
      assert.deepEqual([...new Set(page.line)].filter((l) => l >= 0), [...Array(count).keys()]);
      assert.ok(page.place.every((p) => p >= -1 && p <= 1));
    }
  }
});

test("speech is silent between words, bounded, and the same every time", () => {
  const at = (x: number) => loudness(SAMPLE_PHRASE, x, SAMPLE_TYPICAL);
  assert.equal(at(0), 0);
  assert.equal(at(0.39), 0);
  assert.equal(at(1), 0);
  for (let x = 0; x <= 1; x += 0.001) {
    assert.ok(at(x) >= 0 && at(x) <= 1);
    assert.equal(at(x), at(x));
  }
});
