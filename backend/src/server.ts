import { serve } from "@hono/node-server";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDb } from "./db.ts";
import { createIlmu } from "./ilmu.ts";

const config = loadConfig();
const app = createApp({ db: openDb(config.dbPath), ai: createIlmu(config.ilmu), config });

serve({ fetch: app.fetch, port: config.port }, (info) => {
  console.log(`Bila-Bila Makan API listening on http://localhost:${info.port}`);
  console.log(`AI: ${config.ilmu.model} via ${config.ilmu.baseUrl}`);
});
