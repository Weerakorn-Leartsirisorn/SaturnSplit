import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "vitest";

async function listTsFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await listTsFiles(path)));
    } else if (entry.name.endsWith(".ts")) {
      files.push(path);
    }
  }
  return files;
}

describe("Node ESM relative imports", () => {
  test("api, server, and shared use explicit .js extensions", async () => {
    const files = [
      ...(await listTsFiles("api")),
      ...(await listTsFiles("server")),
      ...(await listTsFiles("shared")),
    ];
    const missing: string[] = [];
    for (const file of files) {
      const source = await readFile(file, "utf8");
      for (const match of source.matchAll(/from\s+["'](\.\.?\/[^"']+)["']/g)) {
        const specifier = match[1] ?? "";
        if (!specifier.endsWith(".js") && !specifier.endsWith(".json")) {
          missing.push(`${file}: ${specifier}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("Vercel API entrypoint does not start the background watcher", async () => {
    const source = await readFile("api/index.ts", "utf8");
    expect(source).not.toMatch(/startWatcher/);
    expect(source).not.toMatch(/setInterval/);
  });
});
