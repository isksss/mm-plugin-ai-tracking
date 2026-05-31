export function exportKeyframes(result, settings = {}) {
  validateExportInput(result, settings);

  const interval = settings.interval ?? 1;
  const smoothing = settings.smoothing ?? 0.7;
  const sampled = result.frames.filter((frame) => frame.frame_index % interval === 0);
  if (sampled.length === 0) {
    throw new Error("tracking result has no sampled frames");
  }

  const smoothed = smoothFrames(sampled, smoothing);
  const animations = [
    animation(
      "x",
      smoothed.map((frame) => ({
        time: frame.time,
        value: centerX(frame.bbox)
      }))
    ),
    animation(
      "y",
      smoothed.map((frame) => ({
        time: frame.time,
        value: centerY(frame.bbox)
      }))
    )
  ];

  if (result.mode === "person" || result.mode === "object") {
    animations.push(
      animation(
        "scale",
        smoothed.map((frame) => ({
          time: frame.time,
          value: scaleForBox(frame.bbox, result.source_width, result.source_height)
        }))
      )
    );
  }

  if (settings.autoCrop) {
    const crops = smoothed.map((frame) => ({
      time: frame.time,
      crop: cropForBox(frame.bbox, result.source_width, result.source_height)
    }));
    animations.push(
      animation(
        "crop_x",
        crops.map(({ time, crop }) => ({ time, value: crop.x }))
      ),
      animation(
        "crop_y",
        crops.map(({ time, crop }) => ({ time, value: crop.y }))
      ),
      animation(
        "crop_width",
        crops.map(({ time, crop }) => ({ time, value: crop.width }))
      ),
      animation(
        "crop_height",
        crops.map(({ time, crop }) => ({ time, value: crop.height }))
      )
    );
  }

  return { animations };
}

export function validateExportInput(result, settings = {}) {
  if (!result || typeof result !== "object") {
    throw new Error("tracking result is required");
  }
  if (!Array.isArray(result.frames) || result.frames.length === 0) {
    throw new Error("tracking result frames are required");
  }
  if (!Number.isFinite(result.source_width) || result.source_width <= 0) {
    throw new Error("source_width must be greater than 0");
  }
  if (!Number.isFinite(result.source_height) || result.source_height <= 0) {
    throw new Error("source_height must be greater than 0");
  }
  const interval = settings.interval ?? 1;
  if (!Number.isInteger(interval) || interval < 1) {
    throw new Error("interval must be an integer greater than 0");
  }
  const smoothing = settings.smoothing ?? 0.7;
  if (!Number.isFinite(smoothing) || smoothing < 0 || smoothing > 1) {
    throw new Error("smoothing must be between 0.0 and 1.0");
  }
}

function smoothFrames(frames, smoothing) {
  const smoothed = [];
  let previous = null;

  for (const frame of frames) {
    const bbox = previous
      ? {
          x: average(previous.x, frame.bbox.x, smoothing),
          y: average(previous.y, frame.bbox.y, smoothing),
          width: average(previous.width, frame.bbox.width, smoothing),
          height: average(previous.height, frame.bbox.height, smoothing)
        }
      : { ...frame.bbox };
    previous = bbox;
    smoothed.push({ ...frame, bbox });
  }

  return smoothed;
}

function average(previous, current, smoothing) {
  return previous * smoothing + current * (1 - smoothing);
}

function animation(property, keyframes) {
  return {
    property,
    easing: "linear",
    keyframes
  };
}

function centerX(bbox) {
  return bbox.x + bbox.width / 2;
}

function centerY(bbox) {
  return bbox.y + bbox.height / 2;
}

function scaleForBox(bbox, sourceWidth, sourceHeight) {
  const sourceArea = sourceWidth * sourceHeight;
  const bboxArea = Math.max(1, bbox.width * bbox.height);
  return Math.max(1, Math.sqrt(sourceArea / bboxArea));
}

function cropForBox(bbox, sourceWidth, sourceHeight) {
  const targetAspect = 9 / 16;
  let height = sourceHeight;
  let width = height * targetAspect;

  if (width > sourceWidth) {
    width = sourceWidth;
    height = width / targetAspect;
  }

  const maxX = Math.max(0, sourceWidth - width);
  const maxY = Math.max(0, sourceHeight - height);
  return {
    x: clamp(centerX(bbox) - width / 2, 0, maxX),
    y: clamp(centerY(bbox) - height / 2, 0, maxY),
    width,
    height
  };
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
