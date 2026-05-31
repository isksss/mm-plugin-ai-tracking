import { createRequire } from "node:module";
import fs from "node:fs";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const opencvJsPath = process.argv[2] || process.env.AI_TRACKING_OPENCV_JS;
const faceCascadePath = process.argv[3] || process.env.AI_TRACKING_FACE_CASCADE;
const hardTimeout = setTimeout(() => {
  console.error("OpenCV.js smoke test timed out");
  process.exit(1);
}, 35_000);

if (!opencvJsPath) {
  console.error("Usage: node scripts/smoke-opencv-js.mjs /path/to/opencv.js");
  process.exit(2);
}

const cv = require(opencvJsPath);
await waitForOpenCv(cv, 30_000);

const context = { console };
vm.createContext(context);
vm.runInContext(fs.readFileSync(new URL("../web/opencv-tracker-core.js", import.meta.url), "utf8"), context);

const result = await context.AiTrackingOpenCv.trackWithOpenCv(cv, {
  mode: "object",
  fps: 30,
  sourceWidth: 32,
  sourceHeight: 24,
  interval: 1,
  target: { x: 4, y: 4, width: 8, height: 8 },
  frames: [
    { frameIndex: 0, data: new Uint8ClampedArray(32 * 24 * 4), width: 32, height: 24 },
    { frameIndex: 1, data: new Uint8ClampedArray(32 * 24 * 4), width: 32, height: 24 }
  ]
});

if (result.mode !== "object" || result.frames.length !== 2) {
  throw new Error(`unexpected smoke result: ${JSON.stringify(result)}`);
}

const smoke = {
  object: {
    mode: result.mode,
    frames: result.frames.length,
    first_bbox: result.frames[0].bbox
  }
};

if (faceCascadePath) {
  const cascadeName = "haarcascade_frontalface_default.xml";
  createOpenCvFile(cv, cascadeName, fs.readFileSync(faceCascadePath));
  const faceResult = await context.AiTrackingOpenCv.trackWithOpenCv(cv, {
    mode: "face",
    fps: 30,
    sourceWidth: 32,
    sourceHeight: 24,
    interval: 1,
    faceCascadePath: cascadeName,
    frames: [{ frameIndex: 0, data: new Uint8ClampedArray(32 * 24 * 4), width: 32, height: 24 }]
  });
  smoke.face = {
    mode: faceResult.mode,
    frames: faceResult.frames.length,
    cascade: cascadeName
  };
}

if (typeof cv.HOGDescriptor === "function") {
  const personResult = await context.AiTrackingOpenCv.trackWithOpenCv(cv, {
    mode: "person",
    fps: 30,
    sourceWidth: 32,
    sourceHeight: 24,
    interval: 1,
    frames: [{ frameIndex: 0, data: new Uint8ClampedArray(32 * 24 * 4), width: 32, height: 24 }]
  });
  smoke.person = {
    mode: personResult.mode,
    frames: personResult.frames.length,
    backend: "hog"
  };
} else {
  smoke.person = {
    skipped: "HOGDescriptor is not available in this OpenCV.js build"
  };
}

console.log(
  JSON.stringify({
    opencv: {
      Mat: typeof cv.Mat,
      matFromImageData: typeof cv.matFromImageData,
      matchTemplate: typeof cv.matchTemplate,
      CascadeClassifier: typeof cv.CascadeClassifier,
      HOGDescriptor: typeof cv.HOGDescriptor
    },
    smoke
  })
);

clearTimeout(hardTimeout);
process.exit(0);

function waitForOpenCv(cv, timeoutMs) {
  if (cv && cv.Mat) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const interval = setInterval(() => {
      if (cv && cv.Mat) {
        clearInterval(interval);
        resolve();
        return;
      }
      if (Date.now() - startedAt > timeoutMs) {
        clearInterval(interval);
        reject(new Error("timed out waiting for OpenCV.js runtime"));
      }
    }, 50);
  });
}

function createOpenCvFile(cv, name, data) {
  if (typeof cv.FS_createDataFile !== "function") {
    throw new Error("OpenCV.js FS_createDataFile is required for cascade smoke");
  }
  try {
    cv.FS_unlink(name);
  } catch {
    // The file is absent on the first run.
  }
  cv.FS_createDataFile("/", name, [...data], true, false, false);
}
