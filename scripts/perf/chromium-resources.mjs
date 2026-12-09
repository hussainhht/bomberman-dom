// Local CDP diagnostics. A page session can sample dedicated worker heaps
// without evaluating page code or allocating extra recording objects.
export async function trackWorkerHeaps(cdp) {
  let id = 0;
  const targets = new Map(), pending = new Map();
  cdp.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => {
    if (targetInfo.type === 'worker') targets.set(sessionId, targetInfo.url);
  });
  cdp.on('Target.detachedFromTarget', ({ sessionId }) => targets.delete(sessionId));
  cdp.on('Target.receivedMessageFromTarget', ({ message }) => {
    const result = JSON.parse(message);
    pending.get(result.id)?.(result.result ?? null);
  });
  await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  return () => Promise.all([...targets].map(([sessionId, url]) => new Promise(resolve => {
    const requestId = ++id;
    const finish = memory => {
      clearTimeout(timeout);
      pending.delete(requestId);
      resolve({ url, memory });
    };
    const timeout = setTimeout(() => finish(null), 1500);
    pending.set(requestId, finish);
    cdp.send('Target.sendMessageToTarget', { sessionId,
      message: JSON.stringify({ id: requestId, method: 'Runtime.getHeapUsage' }), })
      .catch(() => finish(null));
  })));
}

export function installResourceProbe({ trackTimers }) {
  const totals = window.__perfResources = { timeouts: 0, intervals: 0, frames: 0, workers: [] };
  const NativeWorker = window.Worker;
  window.Worker = class extends NativeWorker {
    constructor(url, options) {
      super(url, options);
      this.sample = { url: String(url), createdAt: performance.now(), terminatedAt: null,
        posted: {}, received: {}, playbackReady: [] };
      totals.workers.push(this.sample);
      this.addEventListener('message', ({ data }) => {
        const kind = data?.type ?? data?.kind;
        this.sample.received[kind] = (this.sample.received[kind] ?? 0) + 1;
        if (kind === 'ready' && typeof data.controllerMs === 'number') {
          this.sample.playbackReady.push({ controllerMs: data.controllerMs, usedVerifiedPrefix: data.usedVerifiedPrefix });
        }
      });
    }
    postMessage(data, ...transfer) {
      super.postMessage(data, ...transfer);
      const kind = data?.type ?? data?.kind;
      this.sample.posted[kind] = (this.sample.posted[kind] ?? 0) + 1;
    }
    terminate() {
      this.sample.terminatedAt = performance.now();
      super.terminate();
    }
  };
  if (!trackTimers) return;
  const timeouts = new Set(), intervals = new Set(), frames = new Set();
  const active = (name, set, id, add) => {
    if (add) set.add(id);
    else set.delete(id);
    totals[name] = set.size;
  };
  const setTimeout = window.setTimeout.bind(window);
  const setInterval = window.setInterval.bind(window);
  const clearTimeout = window.clearTimeout.bind(window);
  const clearInterval = window.clearInterval.bind(window);
  const requestAnimationFrame = window.requestAnimationFrame.bind(window);
  const cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  window.setTimeout = (fn, delay, ...args) => {
    if (typeof fn !== 'function') return setTimeout(fn, delay, ...args);
    const id = setTimeout(() => {
      active('timeouts', timeouts, id, false);
      fn.apply(window, args);
    }, delay);
    active('timeouts', timeouts, id, true);
    return id;
  };
  window.setInterval = (...args) => {
    const id = setInterval(...args);
    active('intervals', intervals, id, true);
    return id;
  };
  window.clearTimeout = id => {
    active('timeouts', timeouts, id, false);
    active('intervals', intervals, id, false);
    clearTimeout(id);
  };
  window.clearInterval = id => {
    active('timeouts', timeouts, id, false);
    active('intervals', intervals, id, false);
    clearInterval(id);
  };
  window.requestAnimationFrame = fn => {
    const id = requestAnimationFrame(time => {
      active('frames', frames, id, false);
      fn(time);
    });
    active('frames', frames, id, true);
    return id;
  };
  window.cancelAnimationFrame = id => {
    active('frames', frames, id, false);
    cancelAnimationFrame(id);
  };
}
