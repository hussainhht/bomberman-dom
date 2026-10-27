export type ServerConfig = { host: string; port: number };

export function readServerConfig(env: Record<string, string | undefined> = process.env): ServerConfig {
  const host = env.SERVER_HOST ?? "127.0.0.1";
  const rawPort = env.SERVER_PORT ?? "3000";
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
