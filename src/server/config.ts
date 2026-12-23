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

/** Address other computers on the same network can open; null for a local-only bind. */
export function shareOrigin({ host, port }: ServerConfig, interfaces = networkInterfaces()): string | null {
  if (host !== "0.0.0.0" && host !== "::") return null;
  const candidates = Object.entries(interfaces).flatMap(([name, addresses]) => (addresses ?? [])
    .filter(address => address.family === "IPv4" && !address.internal && !address.address.startsWith("169.254."))
    // Virtual adapters (VPN, WSL, VirtualBox) are usually unreachable for guests.
    .map(address => ({ address: address.address, virtual: /vethernet|virtual|vmware|wsl|docker|tailscale|zerotier|vpn|tun|tap/i.test(name) })));
  const choice = candidates.find(candidate => !candidate.virtual) ?? candidates[0];
  return choice ? `http://${choice.address}:${port}` : null;
}
