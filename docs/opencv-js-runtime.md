# OpenCV.js Runtime

The v1 runtime uses a browser Worker:

- `web/opencv-tracker-core.js`: OpenCV.js tracking implementation.
- `web/opencv-tracker-worker.js`: Worker message bridge.
- `web/opencv-tracker-client.js`: small Promise-based client wrapper.
- `web/keyframe-export.js`: browser-side keyframe/crop export conversion.

Run `bash scripts/build.sh` to copy these files into `dist/web/` next to the plugin wasm component path expected by `plugin.toml`.

Run a smoke test against a concrete OpenCV.js build:

```bash
npm run smoke:opencv -- /path/to/opencv.js
npm run smoke:opencv -- /path/to/opencv.js /path/to/haarcascade_frontalface_default.xml
```

## Initialization

```js
import { AiTrackingWorkerClient } from "./web/opencv-tracker-client.js";

const worker = new Worker("/plugins/ai-tracking/web/opencv-tracker-worker.js");
const client = new AiTrackingWorkerClient(worker, {
  opencvJsUrl: "/opencv/opencv.js",
  cascades: {
    face: {
      path: "haarcascade_frontalface_default.xml",
      url: "/opencv/haarcascade_frontalface_default.xml"
    }
  }
});
```

`opencv.js` must be built with wasm support and hosted next to the wasm file expected by the generated script.

## Tracking

```js
const result = await client.track({
  mode: "object",
  fps: 30,
  sourceWidth: 1920,
  sourceHeight: 1080,
  interval: 3,
  target: { x: 200, y: 120, width: 320, height: 240 },
  frames
});
```

To run tracking and export conversion in one call:

```js
const { result, export: keyframes } = await client.trackAndExport({
  mode: "object",
  fps: 30,
  sourceWidth: 1920,
  sourceHeight: 1080,
  interval: 3,
  smoothing: 0.7,
  autoCrop: true,
  target: { x: 200, y: 120, width: 320, height: 240 },
  frames
});
```

The result shape matches `TrackingResult` in the Rust layer:

```json
{
  "mode": "object",
  "source_width": 1920,
  "source_height": 1080,
  "fps": 30,
  "frames": [
    {
      "frame_index": 0,
      "time": 0,
      "bbox": { "x": 200, "y": 120, "width": 320, "height": 240 },
      "confidence": 1
    }
  ]
}
```

## Build Expectations

The OpenCV.js build must include:

- `imgproc` for grayscale conversion and template matching.
- `objdetect` for `CascadeClassifier` and optional `HOGDescriptor`.

Object tracking intentionally uses template matching in v1, because OpenCV.js builds do not consistently expose KCF/CSRT trackers. KCF/CSRT support should be added as an optional backend when the shipped OpenCV.js build proves those APIs are available.
