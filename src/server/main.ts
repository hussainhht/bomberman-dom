import { fileURLToPath } from "node:url";
import { createApplication } from "./application.js";
import { readServerConfig, routedAddress, serverUrl, shareOrigins } from "./config.js";

let application: Awaited<ReturnType<typeof createApplication>> | undefined;
try {
  // --lan opens the server to other computers on this network.
  const config = readServerConfig(process.argv.includes("--lan") ? { SERVER_HOST: "0.0.0.0", ...process.env } : process.env);
  const [publicOrigin = null, ...otherOrigins] = shareOrigins(config, await routedAddress());
  application = await createApplication({
    frontendDir: process.argv.includes("--dev") ? null : fileURLToPath(new URL("../../dist/", import.meta.url)),
    enableOrchestrator: true,
    shareOrigin: publicOrigin,
  });
  await application.listen(config);
  console.log(`Bombing Bad server: ${serverUrl(config)} (${process.argv.includes("--dev") ? "development transport" : "built frontend"})`);
  if (publicOrigin) {
    console.log(`\n  Friends on the same Wi-Fi can play at:  ${publicOrigin}`);
    if (otherOrigins.length > 0) console.log(`  On another network or hotspot, try:     ${otherOrigins.join("  ")}`);
    console.log("  If the page does not open for them, allow Node.js through the firewall on this computer.\n");
  }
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
