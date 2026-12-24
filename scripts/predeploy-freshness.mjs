#!/usr/bin/env node
/**
 * Pre-deploy upstream freshness check, run by `npm run build` immediately
 * before the Vite build that Workers Builds deploys.
 *
 * The Quality_Gate stays network-free by design, so upstream freshness is
 * enforced here instead. This wrapper delegates to
 * scripts/check-artifact-freshness.mjs and propagates its exit code: a stale
 * or unverifiable upstream handoff fails the build before deploy.
 *
 * The check needs read access to the private upstream repository. It runs
 * with SHARED_ARTIFACT_PAT, GITHUB_TOKEN, or GH_TOKEN in the build
 * environment (the scheduled freshness workflow uses the same secret name).
 * Workers Builds clones only this repository, so provision
 * SHARED_ARTIFACT_PAT in the Workers Builds environment. Without credentials
 * the build fails closed. Use build:dev for an offline local build instead.
 *
 * One exception: the Lovable publisher. It builds the secondary lovable.app
 * copy with Bun and cannot receive build-time secrets, so a credential-less
 * build started by Bun outside Workers Builds and GitHub Actions proceeds
 * with a warning after the full Quality_Gate. Every npm-driven build (Workers
 * Builds, `npm run deploy`) and every CI build stays fail-closed, and a build
 * that does have credentials always runs the check, whoever started it.
 */

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const hasToken = [process.env.SHARED_ARTIFACT_PAT, process.env.GITHUB_TOKEN, process.env.GH_TOKEN].some(
  (value) => Boolean(value?.trim()),
);

const isSet = (value) => Boolean(value?.trim()) && value.trim() !== "0" && value.trim().toLowerCase() !== "false";
const onCanonicalPipeline = isSet(process.env.WORKERS_CI) || isSet(process.env.GITHUB_ACTIONS);
const startedByBun = (process.env.npm_config_user_agent ?? "").trim().toLowerCase().startsWith("bun/");

if (!hasToken && startedByBun && !onCanonicalPipeline) {
  process.stderr.write(
    "predeploy-freshness: WARNING: upstream freshness NOT verified. No credentials are available to this " +
      "Bun-driven build (Lovable publishing), so it continues on the Quality_Gate alone. " +
      "The canonical Workers Builds deploy still requires the check.\n",
  );
  process.exit(0);
}

if (!hasToken) {
  process.stderr.write(
    "predeploy-freshness: refusing deploy because upstream freshness cannot be verified: " +
      "no SHARED_ARTIFACT_PAT, GITHUB_TOKEN, or GH_TOKEN in the build environment. " +
      "Provision SHARED_ARTIFACT_PAT, or use build:dev for an offline local build.\n",
  );
  process.exit(1);
}

const result = spawnSync(
  process.execPath,
  ["scripts/check-artifact-freshness.mjs"],
  { cwd: root, stdio: "inherit", env: process.env },
);
process.exit(result.status ?? 1);
