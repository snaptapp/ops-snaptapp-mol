# Roadmap

## Current
- [x] Add dist/client and dist/server packaging after completed builds on all three build paths; fixture tests verify exact copies, stale-output cleanup and incomplete-build rejection. All 789 tests and automatic preview checks passed; quality/freshness checks and canonical artifacts unchanged. Actual publish remains to be retried.
- [x] Fix the publishing blocker caused by offline npm metadata lookup; empty-cache clean-install regression and all 785 tests passed, automatic preview build OK, sign-in page loaded without errors. Deployment safeguards unchanged; actual publishing not rerun.
- [x] Replace Cloudflare production build secret and retry — user confirmed the approved GitHub token was saved; Michael's Cloudflare API (2) retried production build 43e58c39-c80b-403a-981e-90bcf2b9ad04 on main at dbceeda0afbd163a5d8470bd764e6d681e62bee8. All nine gate members and 780 tests passed, upstream freshness passed at 273d16be19628d7f7edc483d8aea94193d6ccb8b, and build/deploy completed successfully on 2026-12-01 at 05:54 UTC.
- [x] Synchronize shared game artifacts at upstream 273d16be19628d7f7edc483d8aea94193d6ccb8b; 28 artifact destinations verified, live production freshness passed, 22 regression tests passed, and automatic preview build OK.
- [x] Synchronize shared game artifacts at upstream 0f822c3a3719c86bf4bbcc72b56b9d821f05fb76; exact generated copies and 28 destinations verified, production freshness passed, 771 tests passed, automatic preview build OK.
- [x] Complete Cloudflare production deployment — ops-snaptapp-mol version 84bccfc3-a8a2-4a47-9a86-94942535dee7 is confirmed active at 100% traffic by the deployment API; successful build and deploy logs match this version. No safeguards bypassed. Separate Lovable publishing still requires a workspace build-time SHARED_ARTIFACT_PAT; runtime Secrets alone are unavailable to publish builds.
- [x] Apply attached design-system controls across shared exports and dashboard navigation; restore display hierarchy while preserving mobile wrapping and existing actions.
- [x] Expand MCP with pending-report context and guarded external evidence triage; raise batch limit to 50, generate five-tool manifest, verify source/confirmation/admin/audit safeguards and preview UI.
- [ ] Verify new triage tools through an external OAuth client on ops.snaptapp.us — requires canonical GitHub-to-Cloudflare deployment and reconnect; no live report mutations were performed during verification.
- [x] Fix lockfile tests without Git mutations and valid randomized audit inputs; all nine quality-gate checks and 708 tests passed, automatic preview build reports OK, signed-in browser entry verified.
- [ ] Verify moderation dry-run project fallback in the live preview — fallback implemented and 21 targeted tests passed; build blocker removed, real grounded dry-run verification still pending.
- [x] Correct Lovable connection detection and prevent Google Connect from replacing the current account — five tests passed; signed-in browser check verified with refreshed modules. Google linking remains blocked by disabled manual linking and missing managed linking support.
- [ ] Verify new-account creation and password email on canonical ops host — requires managed privileged Cloud account creation on that host and an approved recipient for the end-to-end email check.

## Done
- [x] Add email-based admin onboarding to Team accounts; 27 tests passed, existing-account grant verified signed in, phone layout fits. Email sending was mocked during the browser check.
- [x] Grant the approved Lovable account admin access and replace the cramped access-denied screen; signed-in Overview loaded live data, 320px screen fits, 14 auth tests passed.
- [x] Add protected read-only MCP fact-bank and daily-pack summaries plus browser-local navigation (WebMCP Tools); manifest extracted, 15 security tests passed, consent login return and anonymous 401 verified.
- [x] Enable Lovable sign-in alongside Cloud admin access.
- [x] Connect Cloud accounts to admin pages with server-verified admin roles and no Firebase sign-in (45 tests passed; signed-out redirects verified).
- [x] Lovable Cloud email/password auth for admin team (`/auth` page + root session listener) — verified in browser
- [x] Cloudflare API reconnected in the new workspace (connection std_01m6g2m9pbehzryvxd5rm50kcw, gateway-backed)

## Pending (approved, not started)
- [ ] Verify MCP approve/deny and signed-in reads end-to-end — republish/deploy the consent route first.
- [ ] Grounded Mod Queue Auto-Triager (mod-triage.server.ts, runModQueueAutoTriage, reports.tsx toolbar)
- [ ] Flutter play_hub_screen refactor (needs new repo token + arena_kit recreation)
- [ ] Reporter overturn-rate escalation; ombudsman-vs-human agreement-% dashboard
