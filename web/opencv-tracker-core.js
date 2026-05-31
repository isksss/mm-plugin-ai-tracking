(function (global) {
  "use strict";

  const VALID_MODES = new Set(["face", "person", "object"]);

  function validateTrackingRequest(request) {
    if (!request || typeof request !== "object") {
      throw new Error("tracking request is required");
    }
    if (!VALID_MODES.has(request.mode)) {
      throw new Error(`unsupported tracking mode: ${request.mode}`);
    }
    if (!Array.isArray(request.frames) || request.frames.length === 0) {
      throw new Error("frames are required");
    }
    if (!Number.isFinite(request.fps) || request.fps <= 0) {
      throw new Error("fps must be greater than 0");
    }
    if (!Number.isFinite(request.sourceWidth) || request.sourceWidth <= 0) {
      throw new Error("sourceWidth must be greater than 0");
    }
    if (!Number.isFinite(request.sourceHeight) || request.sourceHeight <= 0) {
      throw new Error("sourceHeight must be greater than 0");
    }
    const interval = request.interval ?? 1;
    if (!Number.isInteger(interval) || interval < 1) {
      throw new Error("interval must be an integer greater than 0");
    }
    if (request.mode === "object") {
      validateRect(request.target, "target");
    }
  }

  function validateRect(rect, name) {
    if (!rect || typeof rect !== "object") {
      throw new Error(`${name} rectangle is required`);
    }
    for (const key of ["x", "y", "width", "height"]) {
      if (!Number.isFinite(rect[key])) {
        throw new Error(`${name}.${key} must be a finite number`);
      }
    }
    if (rect.width <= 0 || rect.height <= 0) {
      throw new Error(`${name}.width and ${name}.height must be greater than 0`);
    }
  }

  function sampleFrames(frames, interval) {
    return frames.filter((frame, index) => {
      const frameIndex = frame.frameIndex ?? index;
      return frameIndex % interval === 0;
    });
  }

  async function trackWithOpenCv(cv, request) {
    validateTrackingRequest(request);
    assertOpenCv(cv);

    const interval = request.interval ?? 1;
    const frames = sampleFrames(request.frames, interval);
    const tracker = createModeTracker(cv, request);
    const trackedFrames = [];

    try {
      for (let index = 0; index < frames.length; index += 1) {
        const frame = frames[index];
        const frameIndex = frame.frameIndex ?? index * interval;
        const image = matFromFrame(cv, frame);
        try {
          const bbox = tracker.track(image, index);
          if (bbox) {
            trackedFrames.push({
              frame_index: frameIndex,
              time: typeof frame.time === "number" ? frame.time : frameIndex / request.fps,
              bbox,
              confidence: bbox.confidence ?? 1
            });
          }
        } finally {
          deleteIfPresent(image);
        }
      }
    } finally {
      deleteIfPresent(tracker);
    }

    return {
      mode: request.mode,
      source_width: request.sourceWidth,
      source_height: request.sourceHeight,
      fps: request.fps,
      frames: trackedFrames
    };
  }

  function assertOpenCv(cv) {
    if (!cv || typeof cv !== "object") {
      throw new Error("OpenCV.js runtime is not loaded");
    }
    if (typeof cv.matFromImageData !== "function") {
      throw new Error("OpenCV.js matFromImageData is required");
    }
  }

  function createModeTracker(cv, request) {
    if (request.mode === "face") {
      return createCascadeTracker(cv, request.faceCascadePath, "face");
    }
    if (request.mode === "person") {
      return createPersonTracker(cv, request);
    }
    return createTemplateTracker(cv, request.target);
  }

  function createCascadeTracker(cv, cascadePath, label) {
    if (!cascadePath) {
      throw new Error(`${label} cascadePath is required`);
    }
    if (typeof cv.CascadeClassifier !== "function") {
      throw new Error("OpenCV.js CascadeClassifier is required");
    }

    const classifier = new cv.CascadeClassifier();
    if (!classifier.load(cascadePath)) {
      deleteIfPresent(classifier);
      throw new Error(`failed to load ${label} cascade: ${cascadePath}`);
    }

    return {
      track(image) {
        const gray = toGray(cv, image);
        const rects = new cv.RectVector();
        try {
          classifier.detectMultiScale(gray, rects, 1.1, 3, 0);
          return largestRect(rects);
        } finally {
          deleteIfPresent(rects);
          deleteIfPresent(gray);
        }
      },
      delete() {
        deleteIfPresent(classifier);
      }
    };
  }

  function createPersonTracker(cv, request) {
    if (typeof cv.HOGDescriptor === "function") {
      const hog = new cv.HOGDescriptor();
      const detector =
        typeof cv.HOGDescriptor_getDefaultPeopleDetector === "function"
          ? cv.HOGDescriptor_getDefaultPeopleDetector()
          : null;
      if (detector && typeof hog.setSVMDetector === "function") {
        hog.setSVMDetector(detector);
      }
      return {
        track(image) {
          if (typeof hog.detectMultiScale !== "function") {
            throw new Error("OpenCV.js HOGDescriptor.detectMultiScale is required");
          }
          const rects = new cv.RectVector();
          const weights = typeof cv.DoubleVector === "function" ? new cv.DoubleVector() : undefined;
          try {
            hog.detectMultiScale(image, rects, weights);
            return largestRect(rects);
          } finally {
            deleteIfPresent(weights);
            deleteIfPresent(rects);
          }
        },
        delete() {
          deleteIfPresent(hog);
          deleteIfPresent(detector);
        }
      };
    }

    if (request.bodyCascadePath) {
      return createCascadeTracker(cv, request.bodyCascadePath, "person");
    }

    throw new Error("person tracking requires HOGDescriptor or bodyCascadePath");
  }

  function createTemplateTracker(cv, target) {
    let template = null;
    let templateSize = { width: target.width, height: target.height };

    return {
      track(image, index) {
        const gray = toGray(cv, image);
        try {
          if (index === 0 || !template) {
            const roi = clampRect(target, image.cols, image.rows);
            template = gray.roi(new cv.Rect(roi.x, roi.y, roi.width, roi.height)).clone();
            templateSize = { width: roi.width, height: roi.height };
            return { ...roi, confidence: 1 };
          }

          const resultCols = gray.cols - template.cols + 1;
          const resultRows = gray.rows - template.rows + 1;
          if (resultCols <= 0 || resultRows <= 0) {
            throw new Error("object template is larger than the frame");
          }

          const result = new cv.Mat();
          try {
            cv.matchTemplate(gray, template, result, cv.TM_CCOEFF_NORMED);
            const match = cv.minMaxLoc(result);
            return {
              x: match.maxLoc.x,
              y: match.maxLoc.y,
              width: templateSize.width,
              height: templateSize.height,
              confidence: match.maxVal
            };
          } finally {
            deleteIfPresent(result);
          }
        } finally {
          deleteIfPresent(gray);
        }
      },
      delete() {
        deleteIfPresent(template);
      }
    };
  }

  function matFromFrame(cv, frame) {
    if (frame.imageData) {
      return cv.matFromImageData(frame.imageData);
    }
    if (frame.data && frame.width && frame.height) {
      return cv.matFromImageData({
        data: frame.data,
        width: frame.width,
        height: frame.height
      });
    }
    throw new Error("frame imageData or RGBA data is required");
  }

  function toGray(cv, image) {
    const gray = new cv.Mat();
    if (typeof cv.cvtColor !== "function") {
      throw new Error("OpenCV.js cvtColor is required");
    }
    cv.cvtColor(image, gray, cv.COLOR_RGBA2GRAY);
    return gray;
  }

  function largestRect(rects) {
    let best = null;
    for (let index = 0; index < rects.size(); index += 1) {
      const rect = rects.get(index);
      const area = rect.width * rect.height;
      if (!best || area > best.width * best.height) {
        best = {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          confidence: 1
        };
      }
    }
    return best;
  }

  function clampRect(rect, width, height) {
    const x = clamp(Math.round(rect.x), 0, Math.max(0, width - 1));
    const y = clamp(Math.round(rect.y), 0, Math.max(0, height - 1));
    const maxWidth = Math.max(1, width - x);
    const maxHeight = Math.max(1, height - y);
    return {
      x,
      y,
      width: clamp(Math.round(rect.width), 1, maxWidth),
      height: clamp(Math.round(rect.height), 1, maxHeight)
    };
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function deleteIfPresent(value) {
    if (value && typeof value.delete === "function") {
      value.delete();
    }
  }

  global.AiTrackingOpenCv = {
    sampleFrames,
    trackWithOpenCv,
    validateTrackingRequest
  };
})(typeof globalThis !== "undefined" ? globalThis : self);
