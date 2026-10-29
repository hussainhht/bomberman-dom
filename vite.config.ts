import { defineConfig } from "vite";
import { readServerConfig, serverUrl } from "./src/server/config.js";

export default defineConfig(() => {
  const target = serverUrl(readServerConfig());
  const proxy = {
    "^/ws/lobby(?:\\?|$)": { target, ws: true },
    "^/ws(?:\\?|$)": { target, ws: true },
  };
  return {
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  };
});
