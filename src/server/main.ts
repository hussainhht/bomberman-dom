import http from "node:http";
import { config } from "./config.js";
import { trackConnections } from "./connections.js";
import { createGameWebSocketServer } from "./websocket.js";


const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, {
      "Content-Type": "application/json",
    });

    res.end(
      JSON.stringify({
        status: "ok",
      }),
    );

    return;
  }

  res.writeHead(404, {
    "Content-Type": "application/json",
  });

  res.end(
    JSON.stringify({
      error: "Not found",
    }),
  );
});

trackConnections(createGameWebSocketServer(server));

server.listen(config.port, () => {
  console.log(`Server running on http://localhost:${config.port}`);
});
