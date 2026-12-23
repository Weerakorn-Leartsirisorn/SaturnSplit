import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import app from "./app.js";
import { startWatcher } from "./reconcile.js";

const port = Number(process.env.PORT ?? (process.env.NODE_ENV === "production" ? 4173 : 8787));
const distReady = existsSync("dist/index.html");

if (distReady) {
  app.use("/*", serveStatic({ root: "./dist" }));
  app.get("*", async (c) => {
    if (c.req.path.startsWith("/api/")) {
      return c.json({ error: "Not found" }, 404);
    }
    const html = await readFile("dist/index.html", "utf8");
    return c.html(html);
  });
}

startWatcher();

serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, (info) => {
  console.log(`SaturnSplit API listening on http://127.0.0.1:${info.port}`);
});
