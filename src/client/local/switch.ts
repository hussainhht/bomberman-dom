import type { BrowserConnection, ConnectionNotification } from "../network/connection.js";

export interface SwitchableConnection extends BrowserConnection {
  /** Leaves the server and plays in this browser. Works with no server at all. */
  playSolo(): void;
  /** Ends solo play and connects to the server again. */
  playOnline(): void;
}

// The session, input and pause clients keep one connection for the life of the page.
export function createSwitchableConnection(online: BrowserConnection, solo: BrowserConnection): SwitchableConnection {
  let current = online;
  const listeners = new Set<(event: ConnectionNotification) => void>();
  for (const source of [online, solo]) {
    source.subscribe(event => {
      if (source !== current) return;
      for (const listener of [...listeners]) listener(event);
    });
  }
  function use(next: BrowserConnection) {
    if (next === current) return;
    // The old side reports its close first, so nothing from it outlives the switch.
    current.disconnect();
    current = next;
    current.connect();
  }
  return {
    playSolo: () => use(solo),
    playOnline: () => use(online),
    connect: () => current.connect(),
    disconnect: () => current.disconnect(),
    getStatus: () => current.getStatus(),
    send: message => current.send(message),
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    dispose() { online.dispose(); solo.dispose(); listeners.clear(); },
  };
}
