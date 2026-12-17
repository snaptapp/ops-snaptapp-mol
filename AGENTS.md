# AGENTS.md — More or Less Admin

> More or Less ops portal. Game services and fact writes belong to `snaptapp/more-or-less`. See [README.md](./README.md) and [quality gate](./docs/QUALITY_GATE.md).

## Critical Invariants

1. **Deploy:** `main` auto-deploys via Workers Builds (`npm run build` → `cf deploy`); the build runs the quality gate plus a required upstream freshness check (`SHARED_ARTIFACT_PAT`/`GITHUB_TOKEN`/`GH_TOKEN`; fails closed without credentials, except the Bun-driven Lovable publisher, which gets no build secrets and warns instead). Use `build:dev` for an offline local build. Never bypass a failed gate.
2. **Packages:** npm only, pinned `npm@10.9.8`; `npm ci`, `package-lock.json` only. `.npmrc` needs `ignore-scripts=false`.
3. **Typecheck:** TypeScript 7 (`typescript7`) for checking; TypeScript 5 for ESLint/AST until tooling converges.
4. **Secrets:** Service account JSON belongs in Worker secrets, never `cloudflare.config.ts`; `FIREBASE_WEB_API_KEY` is publishable. `OPS_ASSISTANT_SECRET` belongs on the live ops Worker `ops-snaptapp-mol` and on the Notion factbank worker, as the same value. Set Notion worker env once with `ntn workers env set`; later `ntn workers deploy` keeps it. Do not print the secret, commit it, reuse `OPS_CRON_SECRET`, or set `OPS_ASSISTANT_ALLOW_CRON_FALLBACK` in production.
5. **Fact writes:** Indexes live in `more-or-less`. Admin creates/imports/report-adds as `pending` only; Foundry alone promotes to `active`. Follow contract-authorized moderation transitions; subject/angle are immutable. Reconciler alone writes `fact_count`. Admin never writes deployed `fact_bank.json`; players receive changes through export → hydration PR → Worker deployment.
6. **DDM-4:** Consume exact vendored kernel/tables/adapters/fixtures, never reimplement or hand-edit them; fail closed on local digest or read-only upstream freshness failure. Track compact-bank producer/hydration paths as coverage-only, because deployed game-bank data remains upstream-owned.
7. **Reconciliation:** Report only, never mutate Firestore or write `fact_count` from reconciliation.
8. **Mobile UI:** Put shared overflow and touch rules in Arena tokens; use the admin drawer and labelled mobile record cards, retaining desktop tables and actions, because the public root redirects to Admin.
9. **Backends:** Firebase remains the game data backend; Cloud accounts at `/auth` authenticate portal calls via `attachCloudAuth` and `requireCloudAdmin`. Verify the live Cloud user and protected `public.user_roles` row on every admin request, never Firebase claims or user-editable metadata. Use public build-time config as the canonical Worker's fallback; do not register a second bearer middleware. Role management uses Cloud RPCs with server-side authorization, while existing Firebase game-account utilities stay separate.
10. **Agent integrations:** `/mcp` requires managed OAuth client claims and live Cloud admin checks before lazy-loading Firebase helpers. Project report data without player identifiers; external evidence triage defaults to dry-run, requires explicit apply confirmation, recomputes source policy against a current snapshot, restricts actions through the existing moderation transaction, and audits the verified caller. Never run long AI batches synchronously in MCP; external clients supply their own sourced reviews. Browser tools stay in their owning screen with fail-open static telemetry.
11. **Auth presentation:** Keep auth-screen layout in `src/admin/auth.css`; authenticated callbacks automatically navigate through the protected portal gate, while denied access retains explicit retry without redirect loops. OAuth returns to public `/auth` with a sanitized destination, never directly to protected pages.
12. **Admin onboarding:** Account creation lazy-loads the privileged Cloud client only after live admin middleware; role grants use the caller-authorized RPC, and password setup uses email recovery without sharing temporary passwords. External hosts without managed account-creation credentials fail closed for new accounts.
13. **Account identities:** Normalize managed identity provider identifiers for display; never use managed OAuth sign-in as an account-link operation, because it can replace the current admin session. Fail clearly without redirecting when linking is unavailable.
14. **Grounded review configuration:** Vertex project selection uses explicit Google/Firebase project overrides, then the existing Firebase service account project, so working Firebase credentials do not require redundant project settings.
15. **Vendored design system:** Repo scans (contract literals, variant checks) skip `src/design-system/<library>-<hash>/`, because that copy is library-owned and cannot be edited locally.
16. **Lockfile test fixtures:** Inject read-only tracking query responses into the checker for disk fixture tests; retain real CLI fail-closed coverage and the production Git adapter, without mutating repository metadata during tests.
17. **Shared UI:** The app entry re-exports attached design-system controls and loads its theme after legacy compatibility tokens, so existing screens use the managed components without rewriting their behavior. Keep mobile wrapping and touch accommodations, but let the attached components own typography and visual variants.
18. **Strategist context:** Keep Daily Blitz editor snapshots in user-role reference messages outside history truncation, never in system instructions, so editor text cannot acquire instruction authority.
19. **Review revisions:** Report cards retain first-seen fact revisions across background refreshes; only a successful resolution followed by changed facts resets revisions and edit values together, so stale reviews cannot overwrite concurrent changes.
20. **Test concurrency:** Cap Vitest at two workers so property tests do not exhaust resources shared with the preview; retain existing timeout and assertion budgets.


<!-- LOVABLE:BEGIN -->
- All build scripts copy completed Cloudflare client/server artifacts into `dist/` for Lovable publishing; preserve `.cloudflare` output and run quality/freshness checks before packaging.
<!-- LOVABLE:END -->
## Essential Commands

```sh
npm ci && npm run dev             # Local dev (cp .env.example .env first)
npm run gate                      # Run Quality_Gate alone (pre-push check)
npm run build                     # Quality_Gate + freshness check + vite build (Workers Builds command)
npm run deploy                    # Manual production deploy (build -> cf deploy)
```

## Notion workers (`ntn`)

Ops Assistant tools live in `notion-workers/`. Workspace Trackdub `01454199-cd94-8168-873e-00038ccb0750`. Factbank worker id `01a0fb75-8c71-77fc-b769-0d2f008a8bd9`. `ntn` is the Notion CLI; if it is missing from `PATH`, it is installed next to the mise Node 22 binary. `workers.json` is gitignored and appears after the first deploy. The CLI cannot attach worker tools. That stays in the agent Settings UI. The agent's instructions are the page parented by the agent (`fb6dfb7d-5260-4ca8-abc1-5d2a3a998f8a`). Replace that page from `notion-workers/AGENT_INSTRUCTIONS.md` with `ntn api -X PATCH /v1/pages/<id>/markdown`.

```sh
ntn login
ntn whoami
ntn workers list

# First create, from the worker directory. Deploy before env set.
cd notion-workers/more-or-less-factbank
ntn workers deploy --name more-or-less-factbank --yes
ntn workers env set OPS_API_BASE_URL=https://ops.snaptapp.us OPS_ASSISTANT_SECRET=...
ntn workers env list

# Code updates keep the remote env.
ntn workers deploy

# Remote smoke uses the worker env. --local reads .env instead.
ntn workers exec factbank_health -d '{}'
ntn workers exec factbank_health --local -d '{}'

# Inspector, once, from notion-workers/cloudflare-state-inspector.
ntn workers deploy --name cloudflare-state-inspector --yes
ntn workers env set CLOUDFLARE_API_TOKEN=... CLOUDFLARE_ACCOUNT_ID=...
ntn workers exec production_health -d '{"project":"more-or-less"}'
```

From the repo root, pass `--worker-id 01a0fb75-8c71-77fc-b769-0d2f008a8bd9` to `env` and `exec` for the factbank worker. The matching Admin secret is `npx cf workers secrets update OPS_ASSISTANT_SECRET --worker ops-snaptapp-mol --type secret_text`. The hostname `ops.snaptapp.us` is that worker, and `cloudflare.config.ts` configures the Worker. The retired `tanstack-start-app` Worker serves nothing.
