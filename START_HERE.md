# CHASER — jury release candidate

This folder contains the complete public repository snapshot plus safety, UI, application-state and validation improvements. No package install is required for the Node application.

## New: financial action inbox (0.3)
Run the server and open http://localhost:8787/history.html. Select SBI / P01, review the detected obligation, approve the scripted simulation, and add exact linked principal and compensation credits. Try P05 (already refunded) and P08 (same amount, unrelated credit). For local user CSV import, use the included template. Read [validation/FINANCIAL_LAB.md](validation/FINANCIAL_LAB.md). No direct account access or new real calls. The original deployed site has not been changed.

## Run the no-key fictional walkthrough
Node 20.11+ (Node 22+ recommended):
```sh
npm test
CHASER_FAKE=1 npm start
```
Open http://localhost:8787. Choose **Try sample · no phone**, Allow the fictional script, then Money received and enter 5000 (principal), date 28 Dec 2026. The compensation remains ₹300; approve a next fictional follow-up only as appropriate. Fake mode does not call Sarvam. Open Simulation Lab for 50 existing genuine Sarvam-generated synthetic recordings and saved historical predictions.

## Deploy live controlled test
Copy .env.example to .env privately. For real Sarvam, set keys, voice agent config, private blob, HTTPS CHASER_ORIGIN, CRON_SECRET, CHASER_TOOL_TOKEN, CHASER_TEST_TOKEN, and operator-verified CHASER_ALLOWED_NUMBERS (no wildcard). use `node --env-file=.env server.mjs` or Vercel environment settings. Do not expose secrets. The tester code must be entered by invited consenting testers only; no actual company calls in this mode. Follow docs/AGENT.md and validation/DEMO_RUNBOOK.md. Review current provider voice settings; updated app code cannot modify Indus automatically.
 
## Evidence
- EVIDENCE.md = untouched historical claims from upstream, supplemented below.
- validation/TEST_RESULTS.txt = new local test run.
- public/lab/record-audit.json = historical per-field reference normalization and working-day discrepancy audit.
- bench/record-eval.mjs = complete-record evaluation tool; missing labels are not counted as matches.
- validation/PILOT.md = four commercial questions, market evidence, test design, real data schema and decision gates.
- validation/pilot.mjs = validates genuine pilot data and reports denominators and costs; pilot-summary.json explicitly shows no collected participants yet.
- validation/DEMO_RUNBOOK.md = consented call and demo sequence.
- RELEASE_READINESS.md = exact scope and blocking gaps.
- validation/ui-smoke.mjs = optional developer browser checks, requires Playwright and Chromium. Not a runtime dependency. Headless Chromium was unavailable in this workspace; execute locally.

## Submission statement
Chaser's narrow invention is obligation reconciliation, not generic voice calling. Archived first-run lab: 7/50 false commitments plain 105B, 1/50 Chaser, with 2 Chaser misses. Archived tuned run: 9/50 vs 0/50, amount-only F1=1.0 for Chaser. Different run, no claim of independent perfection. Do not call synthetic results real users or recovered money. 
