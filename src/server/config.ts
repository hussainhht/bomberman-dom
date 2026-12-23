import { createSocket } from "node:dgram";
import { networkInterfaces } from "node:os";

export type ServerConfig = { host: string; port: number };

export function readServerConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const host = env.SERVER_HOST ?? "127.0.0.1";
  // Hosting platforms assign the public port through PORT.
  const rawPort = env.SERVER_PORT ?? env.PORT ?? "3000";
  const port = Number(rawPort);
  if (!host.trim() || /[\s/\[\]]/.test(host)) {
    throw new Error("SERVER_HOST must be a hostname or an unbracketed IP address.");
  }
  if (!/^\d+$/.test(rawPort) || !Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("SERVER_PORT must be an integer between 1 and 65535.");
  }
  return { host, port };
}

// Wildcard bind addresses still use loopback for the local development proxy.
export function serverUrl({ host, port }: ServerConfig): string {
  if (host === "0.0.0.0") host = "127.0.0.1";
  if (host === "::") host = "::1";
  return `http://${host.includes(":") ? `[${host}]` : host}:${port}`;
}

/**
 * This computer's address on the network its traffic really leaves through.
 * Connecting a UDP socket only consults the routing table; nothing is sent.
 */
export function routedAddress(): Promise<string | null> {
  return new Promise(resolve => {
    const socket = createSocket("udp4");
    const finish = (address: string | null) => { socket.close(); resolve(address); };
    socket.once("error", () => finish(null)); // Offline: no route exists.
    socket.connect(9, "192.0.2.1", () => finish(socket.address().address)); // Reserved documentation address.
  });
}

/** Addresses other computers can try, most likely first; empty for a local-only bind. */
export function shareOrigins({ host, port }: ServerConfig, routed: string | null = null, interfaces = networkInterfaces()): string[] {
  if (host !== "0.0.0.0" && host !== "::") return [];
  // Hotspot, VPN and virtual-machine adapters reach few guests, but may be the only choice.
  const secondary = /vethernet|virtual|vmware|wsl|docker|tailscale|zerotier|vpn|tun|tap|local area connection\*/i;
  const rank = (name: string, address: string) => address === routed ? 0 : secondary.test(name) ? 2 : 1;
  return Object.entries(interfaces)
    .flatMap(([name, addresses]) => (addresses ?? [])
      .filter(({ family, internal, address }) => family === "IPv4" && !internal && !address.startsWith("169.254."))
      .map(({ address }) => ({ address, rank: rank(name, address) })))
    .sort((a, b) => a.rank - b.rank)
    .map(({ address }) => `http://${address}:${port}`);
}
