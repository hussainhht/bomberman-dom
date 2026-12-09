import { createCaptureWorkerHandler } from "./capture-worker.js";
import type { CaptureRequest, CaptureResponse } from "./capture-protocol.js";

const scope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<CaptureRequest>) => void) | null;
  postMessage(message: CaptureResponse): void;
  close(): void;
};

const handle = createCaptureWorkerHandler(message => scope.postMessage(message), () => scope.close());
scope.onmessage = event => handle(event.data);
