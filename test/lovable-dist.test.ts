import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const specifier = new URL("../scripts/prepare-lovable-dist.mjs", import.meta.url).href;
const { prepareLovableDist } = await import(specifier) as {
  prepareLovableDist(root: string): void;
};
const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const root = mkdtempSync(path.join(tmpdir(), "ops-dist-"));
  roots.push(root);
  const worker = path.join(root, ".cloudflare/output/v1/workers/default");
  mkdirSync(path.join(worker, "bundle/assets"), { recursive: true });
  mkdirSync(path.join(worker, "assets/assets"), { recursive: true });
  writeFileSync(path.join(worker, "bundle/index.js"), "export default { fetch() {} };");
  writeFileSync(path.join(worker, "bundle/assets/route.js"), "export const route = 1;");
  writeFileSync(path.join(worker, "assets/assets/app.js"), "console.log('app');");
  return { root, worker };
}

describe("Lovable deployment output", () => {
  it("copies the real server entry, server chunks and client assets into dist", () => {
    const { root, worker } = fixture();
    prepareLovableDist(root);
    for (const [source, target] of [
      ["bundle/index.js", "server/index.js"],
      ["bundle/assets/route.js", "server/assets/route.js"],
      ["assets/assets/app.js", "client/assets/app.js"],
    ] as const) {
      expect(readFileSync(path.join(root, "dist", target), "utf8")).toBe(
        readFileSync(path.join(worker, source), "utf8"),
      );
    }
  });

  it("removes obsolete dist files but preserves canonical Cloudflare artifacts", () => {
    const { root, worker } = fixture();
    mkdirSync(path.join(root, "dist"));
    writeFileSync(path.join(root, "dist/stale.js"), "old");
    prepareLovableDist(root);
    expect(existsSync(path.join(root, "dist/stale.js"))).toBe(false);
    expect(readFileSync(path.join(worker, "bundle/index.js"), "utf8")).toBe("export default { fetch() {} };");
  });

  it("rejects incomplete build output without deleting an existing dist", () => {
    const { root, worker } = fixture();
    rmSync(path.join(worker, "bundle/index.js"));
    mkdirSync(path.join(root, "dist"));
    writeFileSync(path.join(root, "dist/previous.js"), "previous");
    expect(() => prepareLovableDist(root)).toThrow("server entry are missing");
    expect(readFileSync(path.join(root, "dist/previous.js"), "utf8")).toBe("previous");
  });
});