# Tracking Spec

## Modes

- `face`: face position tracking.
- `person`: full body or person bounding box tracking.
- `object`: user-selected object tracking.

## Settings

- `mode`: `face`, `person`, or `object`.
- `smoothing`: `0.0` to `1.0`.
- `interval`: frame sampling interval. `1` means every frame.
- `auto_crop`: generates crop keyframes when enabled.
- `bind`: `none` or `wipe`.
- `target`: required for object mode.

## Result

Tracking results are represented as frame-indexed bounding boxes.

```text
TrackingResult
  mode
  source_width
  source_height
  fps
  frames[]

TrackingFrame
  frame_index
  time
  bbox { x, y, width, height }
  confidence
```

If `time` is `0.0`, export uses `frame_index / fps`.

## Export Mapping

- bbox center x -> `x`
- bbox center y -> `y`
- person/object bbox area -> `scale`
- auto crop -> `crop_x`, `crop_y`, `crop_width`, `crop_height`

`smoothing` uses exponential moving average:

```text
next = previous * smoothing + current * (1.0 - smoothing)
```

`interval` keeps only frames where:

```text
frame_index % interval == 0
```

Object mode requires an initial `target` rectangle.

## OpenCV.js Runtime

The browser runtime lives in `web/opencv-tracker-worker.js`.

It expects make-movie GUI to provide:

- `opencv.js`
- the `.wasm` file referenced by that OpenCV.js build
- optional cascade XML files

The worker returns the same `TrackingResult` shape used by the Rust export layer.

### Face

Face tracking uses `cv.CascadeClassifier`.

Required request field:

- `faceCascadePath`

The cascade file must be preloaded during worker `init` via `cv.createFileFromUrl`.

### Person

Person tracking first tries `cv.HOGDescriptor`. If the OpenCV.js build does not expose HOG, a body cascade can be used.

Optional request field:

- `bodyCascadePath`

### Object

Object tracking uses the first sampled frame and the user-provided `target` rectangle as a template. Subsequent frames are tracked with `cv.matchTemplate` and `cv.minMaxLoc`.

This keeps v1 independent from OpenCV contrib tracker availability. KCF/CSRT can be added later when the OpenCV.js build includes the required modules.
