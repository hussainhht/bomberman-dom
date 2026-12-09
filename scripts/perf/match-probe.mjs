// Runs inside each real browser context. The workload sends normal validated
// intentions on the live socket. Only diagnostics observe received publications.
export function installMatchProbe({ index, suicide, workload, held, measureResults, survive }) {
  const p = window.__perf = { frames: [], longTasks: [], start: null, stopped: false,
    latest: null, startMessage: null, endMessage: null, updates: 0, bombs: 0,
    transitions: {}, maxSimultaneousDetonations: 0, checkpoints: [], recording: null };
  let last = null;
  function frame(now) {
    if (p.start !== null && !p.stopped) {
      if (last !== null) p.frames.push([now - p.start, now - last]);
      last = now;
      if (measureResults && p.endMessage) {
        if (p.resultAt == null && document.querySelector('.results-active .leave-btn, .arena-results-card .leave-btn')) p.resultAt = performance.now() - p.start;
        if (p.replayReadyAt == null && document.querySelector('.watch-replay-btn:enabled')) p.replayReadyAt = performance.now() - p.start;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
  new PerformanceObserver(list => {
    for (const e of list.getEntries()) if (p.start !== null && e.startTime >= p.start) {
      p.longTasks.push({ at: e.startTime - p.start, duration: e.duration });
    }
  }).observe({ type: 'longtask', buffered: true });
  const Native = window.WebSocket;
  window.WebSocket = class extends Native {
    constructor(...args) {
      super(...args);
      let inputSeq = 0, lastSlot = -1, bombed = false, chatted = false, bombSlot = -1, spawn;
      this.addEventListener('message', event => {
        let m;
        try { m = JSON.parse(event.data); } catch { return; }
        if (m.type === 'game:start') {
          Object.assign(p, { frames: [], longTasks: [], checkpoints: [], updates: 0, transitions: {},
            endMessage: null, endAt: null, latest: null, stopped: false, start: performance.now(), startMessage: m,
            resultAt: null, replayReadyAt: null, roomExpiredAt: null, maxSimultaneousDetonations: 0 });
          inputSeq = 0;
          last = null;
          lastSlot = bombSlot = -1;
          bombed = chatted = false;
          spawn = Object.values(m.payload.state.players).find(player => player.nickname === `Perf${index}`);
        }
        if (m.type === 'room:expired' && m.roomId === p.endMessage?.roomId) p.roomExpiredAt = performance.now() - p.start;
        if (m.type !== 'game:update' && m.type !== 'game:end') return;
        p.latest = m;
        p.updates++;
        let detonations = 0;
        for (const t of m.payload.transitions ?? []) {
          p.transitions[t.kind] = (p.transitions[t.kind] ?? 0) + 1;
          if (t.kind === 'detonation') detonations++;
        }
        p.maxSimultaneousDetonations = Math.max(p.maxSimultaneousDetonations, detonations);
        if (m.type === 'game:end') {
          p.endMessage = m;
          p.endAt = performance.now() - p.start;
          return;
        }
        const slot = Math.floor(m.matchTimeMs / 800);
        const refreshSlot = held ? Math.floor(m.matchTimeMs / 100) : slot;
        if ((workload === 'combat' || workload === 'movement') && !suicide && refreshSlot !== lastSlot) {
          lastSlot = refreshSlot;
          let direction = (slot + index) % 2 ? 'left' : 'right';
          // Full-duration lifecycle exercise: use regular intentions to pace
          // inside the spawn cell after the opening combat. Rain is still live.
          const player = spawn && m.payload.state.players[spawn.id];
          if (survive && player && m.matchTimeMs >= 15_000) {
            const target = spawn.x + (direction === 'right' ? 0.10 : -0.10);
            direction = Math.abs(player.x - target) <= 0.13 ? 'none' : player.x < target ? 'right' : 'left';
          }
          this.send(JSON.stringify({ protocolVersion: 1, type: 'player:move', matchId: m.matchId,
            payload: { inputSeq: ++inputSeq, direction } }));
        }
        if (workload === 'pickup' && index === 0 && spawn) {
          // The regular 15 × 15 seed has a block at (1, 4). Test the live
          // drop path with normal movement, a bomb at (1, 3), and entry
          // into the cleared square after a pickup publication.
          const player = m.payload.state.players[spawn.id];
          const pickup = Object.values(m.payload.state.powerups ?? {}).find(item => item.x === 1 && item.y === 4);
          const window = Math.floor(m.matchTimeMs / 100);
          if (window !== lastSlot && player) {
            lastSlot = window;
            this.send(JSON.stringify({ protocolVersion: 1, type: 'player:move', matchId: m.matchId,
              payload: { inputSeq: ++inputSeq, direction: pickup || player.y < 3.35 ? 'down' : 'none' } }));
          }
          if (!bombed && m.tick >= 651 && Math.floor(player?.y) === 3) {
            bombed = true;
            p.bombs++;
            this.send(JSON.stringify({ protocolVersion: 1, type: 'player:bomb', matchId: m.matchId, requestId: 'perf_pickup_bomb', payload: {} }));
          }
        }
        if (workload === 'combat' && !bombed && m.matchTimeMs >= 10000) {
          bombed = true;
          p.bombs++;
          this.send(JSON.stringify({ protocolVersion: 1, type: 'player:bomb', matchId: m.matchId, requestId: 'perf_bomb', payload: {} }));
        }
        // A separate lifecycle scenario reaches a natural result using repeated
        // bomb intentions at the stationary spawns.
        if (suicide && Math.floor(m.matchTimeMs / 4000) > bombSlot) {
          bombSlot = Math.floor(m.matchTimeMs / 4000);
          p.bombs++;
          this.send(JSON.stringify({ protocolVersion: 1, type: 'player:bomb', matchId: m.matchId,
            requestId: `cycle_bomb_${bombSlot}`, payload: {} }));
        }
        if (workload === 'combat' && !chatted && m.matchTimeMs >= 20000) {
          chatted = true;
          this.send(JSON.stringify({ protocolVersion: 1, type: 'chat:send', requestId: 'perf_chat',
            roomId: m.roomId, payload: { text: 'Replay performance run' } }));
        }
        for (const target of [0, 5000, 10000, 30000, 60000, 120000, 180000, 240000]) {
          if (m.matchTimeMs >= target && !p.checkpoints.some(c => c.target === target)) {
            p.checkpoints.push({ target, atMs: performance.now() - p.start, message: m });
          }
        }
      });
    }
  };
}

export function summarizeFrames(frames) {
  if (!frames.length) return null;
  const sorted = frames.map(([, interval]) => interval).sort((left, right) => left - right);
  const quantile = p => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const total = values => values.reduce((sum, value) => sum + value, 0);
  const worst = sorted.slice(-Math.ceil(sorted.length * 0.01));
  const slowFrames = sorted.filter(value => value > 25).length;
  return { frames: sorted.length, fps: 1000 * sorted.length / total(sorted),
    medianMs: quantile(0.5), p95Ms: quantile(0.95), p99Ms: quantile(0.99),
    low1Fps: 1000 * worst.length / total(worst), slowFrames, slowPercent: 100 * slowFrames / sorted.length,
    estimatedMissedVsyncs: total(sorted.map(value => Math.max(0, Math.round(value / (1000 / 60)) - 1))), };
}
