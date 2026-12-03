# Cloud Keepalive Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Improve existing Render/Supabase health-check reliability and establish ongoing operational supervision without adding a hosting provider or paid service.
**Architecture:** Reuse the two existing GitHub Actions workflows and the Node 24 fetch-based script. Add bounded timeout/retry and response-contract validation; use a Codex heartbeat for periodic workflow supervision, not as the five-minute pinger.
**Tech Stack:** Existing Node 24, native fetch/AbortSignal.timeout, GitHub Actions, Codex automation.
**Spec:** Requirements below; user requested automatic cloud management to avoid sleep, following explicit direct execution.

## Baseline and scope
- GitHub repository `SakuraLoveForever/Anime`, main commit `4cc8e7fdfd23327b192f64d8b9eb2e0e3a7dcc26`. Both existing workflows are active; Supabase URL and anon-key repository secrets already exist.
- Baseline keepalive unit tests: 3/3. Existing script accepts any HTTP 2xx, has no timeout/retry. Render cron is every 10 minutes; Supabase every 12 hours. Recent actual GitHub execution gaps are much longer than requested intervals.
- Local Supabase anon read returned 200/empty array. Local Render TLS handshake failed (ECONNRESET), so platform status is being checked using manual GitHub workflow dispatch. Never disable TLS verification or treat the local network failure as proof of service suspension.
- Preserve all previously completed, uncommitted UI changes. Allowed implementation files: `scripts/keepalive.js`, `tests/keepalive.test.js`, `.github/workflows/render-keepalive.yml`, `.github/workflows/supabase-keepalive.yml`, README keepalive section, this plan.
- No dependencies, accounts, new providers, billing changes, user-data writes, schema changes, backend/auth changes, secrets output or service-role usage. Only public health and anon read-only DB probes.
- Publish only reviewed keepalive files when remote main remains the verified baseline; keep UI changes local. Root owns GitHub operations and automation setup; implementer/reviewer do not commit or push.

## Required behavior
- Render probe expects JSON `{status:"ok"}`; Supabase probe expects a JSON array. HTTP 200 HTML/cold-start splash pages are not success.
- Native per-attempt 30-second timeout, including body read, up to 3 attempts with 5-second and 10-second waits. Retry network failures, timeouts, HTTP 408/429/5xx and invalid success payloads. Authentication/configuration and other permanent 4xx failures fail immediately.
- Maintain existing buildRequest/ping exports and invocation style; use minimal test injection for clocks/fetch, no generic retry framework. Never log headers, secrets, raw response bodies or arbitrary remote error text. Failure has target, status/error category and attempt count.
- Render schedule every 5 minutes, offset from minute 0 (e.g. `3-58/5 * * * *`). Keep Supabase 12-hour offset schedule. Increase job timeout to 4 minutes so the bounded retry budget fits. Retain manual dispatch, contents:read and existing Node/action versions.
- Root creates one six-hourly heartbeat that checks workflow enabled state/latest runs, re-enables only inactivity-disabled keepalive workflows, dispatches stale/failing keepalive checks, follows those runs in the current execution, and reports persistent errors without claiming free-tier uptime guarantees. Local automation is not always-on cloud infrastructure.
- Explain official limitations: Render free spins down after 15 idle minutes, shares 750 instance-hours/workspace/month; GitHub schedules can delay/drop and public inactivity disables after 60 days; Supabase may pause low-activity free projects over 7 days. No synthetic repository commits to dodge inactivity policy. Paid plan changes need approval.

## Validation / review focus
- [x] Test-first: valid JSON contracts, HTTP 200 HTML rejection, network/timeout and transient HTTP recovery, permanent 401/403 no retry, three-attempt exhaustion, timeout signal supplied, no leaked response/key text. Unit tests must not sleep real retry durations.
- [x] Implement minimal changes and run `npm test`, `node --check scripts/keepalive.js`, `git diff --check`.
- [x] Inspect workflow schedules/time budgets/permissions and README accuracy. Retain failure evidence.
- [ ] Fresh read-only independent reviewer PASS before publishing any candidate.
- [ ] Root publishes only keepalive files, dispatches both remote workflows, waits for completion, checks step results and current service health, and verifies the heartbeat record.

## Primary sources consulted 2026-12-03
- https://render.com/docs/free
- https://render.com/docs/uptime-best-practices
- https://supabase.com/docs/guides/deployment/going-into-prod
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
- https://docs.github.com/en/rest/actions/workflows
- https://nodejs.org/docs/latest-v24.x/api/globals.html#static-method-abortsignaltimeoutdelay


## Implementation candidate evidence (2026-12-03; independent review pending)
- Changed only the assigned keepalive implementation files: `scripts/keepalive.js`, `tests/keepalive.test.js`, both keepalive workflows, the README keepalive section, and this plan. Prior UI files and design documents were not edited during this stage.
- Native `AbortSignal.timeout(30000)` is passed to each fetch and remains attached during JSON body consumption. The script retries at most three times with 5000ms/10000ms delays; the bounded request/wait budget is 105 seconds. Minimal fourth-argument timing hooks let unit tests avoid real retry sleeps.
- Valid success payloads are Render JSON with `status: "ok"` and Supabase JSON arrays. Retry categories are network/timeout, HTTP 408/429/5xx and invalid 2xx contracts; permanent HTTP 4xx and invalid/missing request configuration fail immediately. Remote payloads, exception text, URLs and credentials are absent from result/error logs; success and failure include attempt counts.
- Test-first red run: `node --test tests/keepalive.test.js` had **2 passing / 9 failing** before implementation, exposing absent contracts, retries, timeout, sanitized failures and configuration handling. The old test expecting raw HTTP error-body text was replaced because that behavior violates the new logging requirement.
- Final keepalive unit run: **13/13 pass**. It covers valid object/array success, HTTP 200 HTML and wrong payload recovery, HTTP 408/429/500/503 recovery, network and timeout recovery, 400/401/403/404 fail-fast, three-attempt exhaustion, five/ten-second injected delays, distinct timeout signals, native default signal, timeout during body reading, configuration errors, and sanitized messages.
- Final full `npm test`: **30/30 pass**. `node --check scripts/keepalive.js` and `git diff --check` pass. Git printed only the repository's LF-to-CRLF conversion notices for the two modified JS files, not whitespace errors.
- Workflow diff inspection confirms Render cron `3-58/5 * * * *`, unchanged Supabase cron `17 */12 * * *`, four-minute jobs, manual dispatch, `contents: read`, actions/checkout@v6, actions/setup-node@v6 and Node 24 retained. No dependency changes.
- README documents best-effort behavior and official free-tier/scheduler limitations; it describes the six-hour local supervisor as optional/general mechanism, not as an always-on cloud request source or a verified configuration claim.
- Coordinator-reported baseline operational evidence: manual existing Render workflow run `47052531343` and Supabase run `47052534777` both completed successfully, including their probe steps. Thus the local Render TLS ECONNRESET is not proof of cloud service downtime. Coordinator also reports ACTIVE Codex heartbeat `anime`, every six hours at minute 17 with failed-run notifications; existing secrets were untouched. These are root-owned operational checks, not implementer-side mutations.
- Not run by implementer: publication, live candidate workflow dispatch, live provider reconfiguration, real 30-second wait/exhaustion, or paid plan changes. Unit timeout/body tests use native AbortController signals with injected immediate aborts; no real secrets or user data are used. Root owns publication and final live verification after an independent PASS.
