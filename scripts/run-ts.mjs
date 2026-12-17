#!/usr/bin/env node
/**
 * Run a TypeScript file from this project in Node, with the "@/..." alias
 * resolved (uses Vite's SSR module loader — no extra dependency).
 *
 *   node scripts/run-ts.mjs scripts/checks/data.check.ts
 *
 * Use it for quick runtime sanity checks of data / pure logic: write a small
 * script under scripts/checks/ that imports from "@/..." and prints or throws.
 * It does not bind a port, so it is safe while the dev server is running.
 */
import { relative, resolve } from "node:path";
import { createServer } from "vite";

const file = process.argv[2];
if (!file) {
  console.error("Usage: node scripts/run-ts.mjs <file.ts>");
  process.exit(2);
}

const server = await createServer({
  configFile: false,
  root: process.cwd(),
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { "@": resolve("src") } },
});

let failed = false;
try {
  // Root-relative id ("/scripts/checks/x.check.ts") — survives spaces in the project path.
  const id = `/${relative(process.cwd(), resolve(file)).replace(/\\/g, "/")}`;
  const mod = await server.ssrLoadModule(id);
  if (typeof mod.default === "function") await mod.default();
} catch (error) {
  failed = true;
  console.error(error);
} finally {
  await server.close();
}
process.exit(failed ? 1 : 0);
