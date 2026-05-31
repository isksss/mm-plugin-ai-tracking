import assert from "node:assert/strict";
import test from "node:test";
import { exportKeyframes } from "./keyframe-export.js";

test("exportKeyframes converts tracking result to x and y animations", () => {
  const exported = exportKeyframes(
    {
      mode: "face",
      source_width: 1920,
      source_height: 1080,
      frames: [
        {
          frame_index: 0,
          time: 0,
          bbox: { x: 10, y: 20, width: 100, height: 80 }
        },
        {
          frame_index: 1,
          time: 1 / 30,
          bbox: { x: 20, y: 40, width: 100, height: 80 }
        }
      ]
    },
    { smoothing: 0 }
  );

  assert.equal(exported.animations[0].property, "x");
  assert.equal(exported.animations[0].keyframes[0].value, 60);
  assert.equal(exported.animations[0].keyframes[1].value, 70);
  assert.equal(exported.animations[1].property, "y");
  assert.equal(exported.animations[1].keyframes[0].value, 60);
  assert.equal(exported.animations[1].keyframes[1].value, 80);
});

test("exportKeyframes includes scale and crop animations", () => {
  const exported = exportKeyframes(
    {
      mode: "object",
      source_width: 1920,
      source_height: 1080,
      frames: [
        {
          frame_index: 0,
          time: 0,
          bbox: { x: 760, y: 240, width: 400, height: 600 }
        }
      ]
    },
    { smoothing: 0, autoCrop: true }
  );

  const properties = exported.animations.map((animation) => animation.property);
  assert.deepEqual(properties, [
    "x",
    "y",
    "scale",
    "crop_x",
    "crop_y",
    "crop_width",
    "crop_height"
  ]);
});
