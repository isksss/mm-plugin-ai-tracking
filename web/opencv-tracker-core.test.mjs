import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = fs.readFileSync(new URL("./opencv-tracker-core.js", import.meta.url), "utf8");

function loadCore() {
  const context = { console };
  vm.createContext(context);
  vm.runInContext(source, context);
  return context.AiTrackingOpenCv;
}

test("validateTrackingRequest rejects invalid interval", () => {
  const core = loadCore();

  assert.throws(
    () =>
      core.validateTrackingRequest({
        mode: "face",
        fps: 30,
        sourceWidth: 1920,
        sourceHeight: 1080,
        interval: 0,
        frames: [{ data: new Uint8ClampedArray(4), width: 1, height: 1 }]
      }),
    /interval/
  );
});

test("validateTrackingRequest requires target for object mode", () => {
  const core = loadCore();

  assert.throws(
    () =>
      core.validateTrackingRequest({
        mode: "object",
        fps: 30,
        sourceWidth: 1920,
        sourceHeight: 1080,
        frames: [{ data: new Uint8ClampedArray(4), width: 1, height: 1 }]
      }),
    /target/
  );
});

test("sampleFrames uses frameIndex when present", () => {
  const core = loadCore();
  const sampled = core.sampleFrames(
    [
      { frameIndex: 10 },
      { frameIndex: 11 },
      { frameIndex: 12 },
      { frameIndex: 13 }
    ],
    2
  );

  assert.deepEqual(
    sampled.map((frame) => frame.frameIndex),
    [10, 12]
  );
});

test("trackWithOpenCv returns object tracking result shape", async () => {
  const core = loadCore();
  const cv = createFakeOpenCv();
  const result = await core.trackWithOpenCv(cv, {
    mode: "object",
    fps: 30,
    sourceWidth: 640,
    sourceHeight: 360,
    interval: 1,
    target: { x: 10, y: 20, width: 30, height: 40 },
    frames: [
      { frameIndex: 0, data: new Uint8ClampedArray(640 * 360 * 4), width: 640, height: 360 },
      { frameIndex: 1, data: new Uint8ClampedArray(640 * 360 * 4), width: 640, height: 360 }
    ]
  });

  assert.equal(result.mode, "object");
  assert.equal(result.source_width, 640);
  assert.equal(result.source_height, 360);
  assert.equal(result.frames.length, 2);
  assert.deepEqual(plain(result.frames[0].bbox), {
    x: 10,
    y: 20,
    width: 30,
    height: 40,
    confidence: 1
  });
  assert.deepEqual(plain(result.frames[1].bbox), {
    x: 42,
    y: 24,
    width: 30,
    height: 40,
    confidence: 0.85
  });
});

test("trackWithOpenCv deletes tracker resources", async () => {
  const core = loadCore();
  const cv = createFakeOpenCv();
  let deleted = false;
  const originalDelete = cv.Mat.prototype.delete;
  cv.Mat.prototype.delete = function deleteMat() {
    if (this.isTemplate) {
      deleted = true;
    }
    originalDelete.call(this);
  };

  await core.trackWithOpenCv(cv, {
    mode: "object",
    fps: 30,
    sourceWidth: 640,
    sourceHeight: 360,
    interval: 1,
    target: { x: 10, y: 20, width: 30, height: 40 },
    frames: [{ frameIndex: 0, data: new Uint8ClampedArray(640 * 360 * 4), width: 640, height: 360 }]
  });

  assert.equal(deleted, true);
});

function createFakeOpenCv() {
  class Mat {
    constructor(cols = 0, rows = 0) {
      this.cols = cols;
      this.rows = rows;
    }

    roi(rect) {
      return new Mat(rect.width, rect.height);
    }

    clone() {
      const mat = new Mat(this.cols, this.rows);
      mat.isTemplate = true;
      return mat;
    }

    delete() {}
  }

  class Rect {
    constructor(x, y, width, height) {
      this.x = x;
      this.y = y;
      this.width = width;
      this.height = height;
    }
  }

  return {
    COLOR_RGBA2GRAY: 0,
    TM_CCOEFF_NORMED: 5,
    Mat,
    Rect,
    matFromImageData(imageData) {
      return new Mat(imageData.width, imageData.height);
    },
    cvtColor(source, destination) {
      destination.cols = source.cols;
      destination.rows = source.rows;
    },
    matchTemplate() {},
    minMaxLoc() {
      return {
        maxLoc: { x: 42, y: 24 },
        maxVal: 0.85
      };
    }
  };
}

function plain(value) {
  return JSON.parse(JSON.stringify(value));
}
