# Release readiness, 29 Dec 2026

Statuses: Deployment verified · Locally verified · Implemented · Blocked (needs a person) · Deferred.

## Decision: CONDITIONAL GO

Everything below can be shown and checked except one thing. **No real Sarvam call has yet gone through the webhook, the transcript reading and the update to the case.** Until it has, the live voice path is unverified. The public sample case replays a written script that is clearly labelled as one.

## Gates

| Gate | Status | Evidence |
|---|---|---|
| **A. A real call, end to end** | **Blocked (needs a person)** | Live configuration checked: `/api/status` shows calls on, allowlist 1, webhook URL set. Agent "Chaser Agent" v1 Draft has the read-back instruction (saved, checked after a reload). Not yet seen: a real `interaction_transcript` and how it names speakers. |
| B. Money handled correctly | Deployment verified | Live sample case (Sunrise Bank ATM, ₹5,000, 20 Dec, RBI deadline T+5 = 25 Dec): ₹300 compensation (3 days × ₹100 as of 28 Dec, frozen when the money comes back). A promise is never shown as money received. After ₹5,000 is marked received, ₹300 stays open and the follow-up asks only about compensation. Tests: `tests/obligations.test.mjs`, `tests/server.test.mjs`. |
| C. Security and permission | Deployment verified for the items listed | Calls only to the allowlisted test number (kept in Vercel settings, not in the repo). Approval is used up in one conditional write, so a second tap gets 409. The webhook needs a secret per call, and each call's outcome is claimed in one atomic write (two copies sent at once are processed once; tested). The public sample never dials anyone. Secrets live only in Vercel and `.env`. The preview TTS model's id is kept out of the repo. |
| D. Usable by a visitor | Deployment verified | Mobile and desktop layouts checked in Chrome. The sample needs no phone and no account. States are always spelled out in words, never by colour alone. |
| E. Honest science | Locally verified | Six blind sets, each frozen by hash before any run, 3 runs each, every run reported in EVIDENCE.md. Tuned-on sets are named as spent. |
| F. Users and money | **Not measured** | No users have been interviewed, no price has been offered, and call cost is assumed (about ₹46 per case). |
| G. Submission | Blocked (needs a person) | Form, video, and Discord checkpoint. |

## What only the founder can do

1. **Test call, not recorded (10 min, blocks Gate A).** Open https://chaser-drab.vercel.app, add the ATM case with your allowlisted test number as the care number, and tap **Allow**. Answer, play the bank, and read the 6 lines in the Demo section of EVIDENCE.md. Reply **"yes, correct"** when Chaser reads the terms back. Then tell me. I will check the transcript format and the speaker roles, then the promise, the ledger and the follow-up.
2. **Recorded call (10 min).** The same steps, recorded with QuickTime. Afterwards I'll put a redacted copy of the transcript in `demo/call-transcript.json`. The sample case then replays it, labelled as a recorded demo call.
3. **Ten short interviews (optional, about 1 hour).** Ask about a stuck refund: how much, how long, how many calls, would they let Chaser call after seeing exactly what it will say, and would they pay ₹79. Write down answers only, no names.
4. **Submission:** the video, the hackathon form, the Discord checkpoint, and the Sarvam feedback (the draft is kept private). Nothing gets submitted without you.

## Known limits

- **Recall:** on fresh wording, Chaser misses a share of real promises (see EVIDENCE.md, latest run). When it does, it keeps the case open and asks again.
- **Transcripts:** all are AI-written, labelled by one annotator, and the audio test used synthetic speech only.
- **RBI reading:** our own, with no legal review.
