import { fileURLToPath } from "node:url";
import { build, defineConfig, type Plugin } from "vite";
import { readServerConfig, serverUrl } from "./src/server/config.js";

function inlineReplayWorkerInDev(): Plugin {
  const workerImport = "./playback.worker.ts?worker&inline";
  const moduleId = "\0inline-match-replay-worker";
  const entry = fileURLToPath(new URL("./src/client/replay/playback.worker.ts", import.meta.url));
  let inputs = new Set<string>();

  return {
    name: "inline-match-replay-worker",
    apply: "serve",
    enforce: "pre",
    resolveId(id) {
      if (id === workerImport) return moduleId;
    },
    async load(id) {
      if (id !== moduleId) return;
      // Vite only honors &inline in a build. Serve the replay worker code with
      // the dev client too, so the first Watch Replay click can happen offline.
      const result = await build({
        configFile: false,
        publicDir: false,
        logLevel: "warn",
        build: { write: false, minify: true, lib: { entry, formats: ["es"] } },
      });
      const [output] = Array.isArray(result) ? result : [result];
      const [worker] = output && "output" in output ? output.output : [];
      if (worker?.type !== "chunk" || worker.imports.length || worker.dynamicImports.length) {
        throw new Error("Expected a self-contained replay worker.");
      }
      inputs = new Set(worker.moduleIds);
      for (const input of inputs) this.addWatchFile(input);
      return `
        const source = ${JSON.stringify(worker.code)};
        export default function InlineReplayWorker(options) {
          const url = URL.createObjectURL(new Blob([source], { type: "text/javascript" }));
          try {
            return new Worker(url, { ...options, type: "module" });
          } finally {
            URL.revokeObjectURL(url);
          }
        }
      `;
    },
    handleHotUpdate({ file, modules, server }) {
      if (!inputs.has(file)) return;
      const worker = server.moduleGraph.getModuleById(moduleId);
      if (worker) return [...new Set([...modules, worker])];
    },
  };
}

export default defineConfig(() => {
  const target = serverUrl(readServerConfig());
  const proxy = {
    "^/ws/lobby(?:\\?|$)": { target, ws: true },
    "^/ws(?:\\?|$)": { target, ws: true },
  };
  return {
    plugins: [inlineReplayWorkerInDev()],
    server: { host: "127.0.0.1", port: 5173, strictPort: true, proxy },
    preview: { host: "127.0.0.1", port: 4173, strictPort: true, proxy },
  };
});
