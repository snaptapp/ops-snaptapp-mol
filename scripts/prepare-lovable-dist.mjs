import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Adapt the build output layout without altering the canonical deploy artifacts. */
export function prepareLovableDist(root = process.cwd()) {
  const worker = path.join(root, ".cloudflare/output/v1/workers/default");
  const server = path.join(worker, "bundle");
  const client = path.join(worker, "assets");
  if (!existsSync(path.join(server, "index.js")) || !existsSync(client)) {
    throw new Error("Cannot prepare dist: the completed client assets and server entry are missing.");
  }
  const dist = path.join(root, "dist");
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  cpSync(server, path.join(dist, "server"), { recursive: true });
  cpSync(client, path.join(dist, "client"), { recursive: true });
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  prepareLovableDist();
  console.log("prepare-lovable-dist: copied completed client and server output into dist/.");
}