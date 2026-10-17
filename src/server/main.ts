import { fileURLToPath } from "node:url";
import { createApplication } from "./application.js";
import { trackConnections } from "./connections.js";
import { readServerConfig, serverUrl } from "./config.js";

let application: Awaited<ReturnType<typeof createApplication>> | undefined;
try {
  const config = readServerConfig();
  application = await createApplication({
    frontendDir: process.argv.includes("--dev") ? null : fileURLToPath(new URL("../../dist/", import.meta.url)),
  });
  trackConnections(application.transport);
  await application.listen(config);
  console.log(`Bombing Bad server: ${serverUrl(config)} (${process.argv.includes("--dev") ? "development transport" : "built frontend"})`);
  const shutdown = async () => {
    process.off("SIGINT", shutdown);
    process.off("SIGTERM", shutdown);
    await application?.close();
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
} catch (error) {
  console.error(`Server startup failed: ${error instanceof Error ? error.message : String(error)}`);
  await application?.close();
  process.exitCode = 1;
}
