import { exportKeyframes } from "./keyframe-export.js";

export class AiTrackingWorkerClient {
  constructor(worker, { opencvJsUrl, cascades = {} }) {
    this.worker = worker;
    this.nextId = 1;
    this.pending = new Map();
    this.worker.onmessage = (event) => this.handleMessage(event.data);
    this.ready = this.request({
      type: "init",
      opencvJsUrl,
      cascades
    });
  }

  async track(request, transfer = []) {
    await this.ready;
    return this.request({ type: "track", request }, transfer);
  }

  async trackAndExport(request, exportSettings = {}, transfer = []) {
    const result = await this.track(request, transfer);
    return {
      result,
      export: exportKeyframes(result, {
        interval: request.interval,
        smoothing: request.smoothing,
        autoCrop: request.autoCrop,
        ...exportSettings
      })
    };
  }

  request(message, transfer = []) {
    const id = this.nextId;
    this.nextId += 1;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ ...message, id }, transfer);
    });
  }

  handleMessage(message) {
    const pending = this.pending.get(message.id);
    if (!pending) {
      return;
    }
    this.pending.delete(message.id);

    if (message.type === "error") {
      pending.reject(new Error(message.error));
      return;
    }
    if (message.type === "result") {
      pending.resolve(message.result);
      return;
    }
    pending.resolve(message);
  }
}
