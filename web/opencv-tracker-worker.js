importScripts("./opencv-tracker-core.js");

let cvReady = null;
let cvRuntime = null;

self.onmessage = async (event) => {
  const message = event.data || {};
  try {
    if (message.type === "init") {
      await initializeOpenCv(message);
      self.postMessage({ id: message.id, type: "ready" });
      return;
    }

    if (message.type === "track") {
      await ensureReady();
      const result = await self.AiTrackingOpenCv.trackWithOpenCv(cvRuntime, message.request);
      self.postMessage({ id: message.id, type: "result", result });
      return;
    }

    throw new Error(`unsupported worker message type: ${message.type}`);
  } catch (error) {
    self.postMessage({
      id: message.id,
      type: "error",
      error: error instanceof Error ? error.message : String(error)
    });
  }
};

async function initializeOpenCv(message) {
  if (cvReady) {
    return cvReady;
  }
  if (!message.opencvJsUrl) {
    throw new Error("opencvJsUrl is required");
  }

  importScripts(message.opencvJsUrl);
  cvReady = waitForOpenCv();
  await cvReady;
  await preloadCascadeFiles(message.cascades || {});
}

async function ensureReady() {
  if (!cvReady) {
    throw new Error("worker is not initialized");
  }
  await cvReady;
}

function waitForOpenCv() {
  if (!self.cv) {
    return Promise.reject(new Error("OpenCV.js did not create global cv"));
  }

  if (self.cv.Mat) {
    cvRuntime = self.cv;
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    let completed = false;
    const timeout = setTimeout(() => {
      finish(null, new Error("timed out waiting for OpenCV.js runtime"));
    }, 30_000);
    const interval = setInterval(() => {
      if (self.cv && self.cv.Mat) {
        finish(self.cv);
      }
    }, 50);
    const previous = self.cv.onRuntimeInitialized;
    self.cv.onRuntimeInitialized = () => {
      if (typeof previous === "function") {
        previous();
      }
      finish(self.cv);
    };

    if (typeof self.cv.then === "function") {
      self.cv.then(
        (runtime) => {
          finish(runtime || self.cv);
        },
        (error) => finish(null, error)
      );
    }

    function finish(runtime, error) {
      if (completed) {
        return;
      }
      completed = true;
      clearTimeout(timeout);
      clearInterval(interval);
      if (error) {
        reject(error);
        return;
      }
      cvRuntime = runtime || self.cv;
      self.cv = cvRuntime;
      resolve();
    }
  });
}

async function preloadCascadeFiles(cascades) {
  const entries = Object.entries(cascades).filter(([, config]) => config && config.url && config.path);
  await Promise.all(
    entries.map(([, config]) => createFileFromUrl(config.path, config.url))
  );
}

function createFileFromUrl(path, url) {
  return new Promise((resolve, reject) => {
    if (!cvRuntime || typeof cvRuntime.createFileFromUrl !== "function") {
      reject(new Error("OpenCV.js createFileFromUrl is required to load cascade files"));
      return;
    }
    cvRuntime.createFileFromUrl(path, url, resolve, reject);
  });
}
