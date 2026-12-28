import assert from "node:assert/strict";
import { test } from "node:test";
import { captionOpacity, FILM_END, poseAt, recordedAt, SCENES, type SceneId, spokenAt, typedAt } from "../src/story/timeline.ts";

const ids = Object.keys(SCENES) as SceneId[];
const steps = Array.from({ length: Math.round(FILM_END * 100) + 1 }, (_, i) => i / 100);

test("every caption is fully shown where its scene rests", () => {
  for (const id of ids) assert.equal(captionOpacity(id, SCENES[id].rest), 1, id);
});

test("two captions never share the screen", () => {
  for (const s of steps) {
    const shown = ids.filter((id) => captionOpacity(id, s) > 0.01);
    assert.ok(shown.length <= 1, `${shown.join(" and ")} at ${s}`);
  }
});

test("the pose starts and ends on the parrot and never jumps or goes back", () => {
  assert.equal(poseAt(0), 0);
  assert.equal(poseAt(FILM_END), 4);
  for (let i = 1; i < steps.length; i++) {
    const move = poseAt(steps[i] as number) - poseAt(steps[i - 1] as number);
    assert.ok(move >= 0 && move < 0.02, `moved ${move} at ${steps[i]}`);
  }
});

test("record, type and speak each finish before the next one needs it", () => {
  assert.equal(recordedAt(SCENES.sample.rest), 1);
  assert.equal(typedAt(SCENES.type.rest), 1);
  assert.equal(spokenAt(SCENES.type.rest), 0);
  assert.equal(spokenAt(SCENES.speak.rest), 1);
});
