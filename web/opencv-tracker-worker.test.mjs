import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import vm from "node:vm";

const coreSource = fs.readFileSync(new URL("./opencv-tracker-core.js", import.meta.url), "utf8");
const workerSource = fs.readFileSync(new URL("./opencv-tracker-worker.js", import.meta.url), "utf8");

test("worker init supports Promise based OpenCV.js runtime", async () => {
  const fakeRuntime = createFakeOpenCv();
  const messages = [];
  const context = {
    clearInterval,
    clearTimeout,
    console,
    self: {
      cv: null,
      postMessage(message) {
        messages.push(message);
      }
    },
    setInterval,
    setTimeout
  };
  context.globalThis = context.self;
  context.importScripts = (url) => {
    if (url === "./opencv-tracker-core.js") {
      vm.runInContext(coreSource, context);
      return;
    }
    if (url === "/opencv.js") {
      context.self.cv = Promise.resolve(fakeRuntime);
      return;
    }
    throw new Error(`unexpected importScripts url: ${url}`);
  };
  vm.createContext(context);
  vm.runInContext(workerSource, context);

  await context.self.onmessage({
    data: {
      id: 1,
      type: "init",
      opencvJsUrl: "/opencv.js"
    }
  });

  assert.deepEqual(plain(messages), [{ id: 1, type: "ready" }]);

  await context.self.onmessage({
    data: {
      id: 2,
      type: "track",
      request: {
        mode: "object",
        fps: 30,
        sourceWidth: 640,
        sourceHeight: 360,
        interval: 1,
        target: { x: 10, y: 20, width: 30, height: 40 },
        frames: [{ frameIndex: 0, data: new Uint8ClampedArray(640 * 360 * 4), width: 640, height: 360 }]
      }
    }
  });

  assert.equal(messages[1].type, "result", messages[1].error);
});

test("worker tracks object frames and posts result", async () => {
  const fakeRuntime = createFakeOpenCv();
  const messages = [];
  const context = {
    clearInterval,
    clearTimeout,
    console,
    self: {
      cv: fakeRuntime,
      postMessage(message) {
        messages.push(message);
      }
    },
    setInterval,
    setTimeout
  };
  context.globalThis = context.self;
  context.importScripts = (url) => {
    if (url === "./opencv-tracker-core.js") {
      vm.runInContext(coreSource, context);
      return;
    }
    if (url === "/opencv.js") {
      return;
    }
    throw new Error(`unexpected importScripts url: ${url}`);
  };
  vm.createContext(context);
  vm.runInContext(workerSource, context);

  await context.self.onmessage({
    data: {
      id: 1,
      type: "init",
      opencvJsUrl: "/opencv.js"
    }
  });
  await context.self.onmessage({
    data: {
      id: 2,
      type: "track",
      request: {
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
      }
    }
  });

  assert.equal(messages[1].id, 2);
  assert.equal(messages[1].type, "result", messages[1].error);
  assert.equal(messages[1].result.mode, "object");
  assert.equal(messages[1].result.frames.length, 2);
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
      return new Mat(this.cols, this.rows);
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
