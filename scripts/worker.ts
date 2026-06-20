import { sqlClient } from "@/db";
import { runWorker } from "@/lib/worker";
import { createServer } from "node:http";

const server = createServer((_request, response) => {
  response.writeHead(200, { "Content-Type": "application/json" });
  response.end('{"status":"ok","role":"worker"}');
});
server.listen(Number(process.env.PORT ?? 3000), "0.0.0.0");

void runWorker().catch(async (error) => {
  console.error(error);
  server.close();
  await sqlClient.end();
  process.exitCode = 1;
});
