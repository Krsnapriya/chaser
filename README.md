# Chaser

**Indian companies count on three things: you don't speak their language, you don't know your rights, and you'll forget what they promised. Chaser fixes all three.**

Tell Chaser about a wrong bill, a stuck refund or a failed UPI payment, in any of 10 Indian languages or English. It works out what you're owed, and after you say yes, a Sarvam voice agent phones the company **in the company's language**, demands it, and brings back a **sealed record of what they promised**. On the promised date it asks you before following up.

**Live:** https://chaser-drab.vercel.app · tap **Try the sample case** (no phone number needed)
Built for the Sarvam AI Year-End Hackathon, **Stop Procrastinating** track.

## What makes it different
1. **Language bridge.** You speak Telugu; Chaser calls the bank in English or Hindi (`app_overrides.initial_language_name`), then tells you the outcome back in Telugu. Saaras → Voice Agents → Mayura → Bulbul.
2. **It knows what you're owed.** For a failed UPI / IMPS / ATM / card / wallet payment, code (not the model) applies the RBI turnaround-time rule and works out the ₹100-a-day compensation that is due automatically, then the agent asks for it on the call. Source: *RBI (Digital Payments – Customer Protection) Directions, 2026*, RBI/DPSS/2026-27/484, para 4 and Table 1 ([lib/rights.mjs](lib/rights.mjs), tested at every deadline boundary).
3. **A promise ledger.** When the call ends, Sarvam's webhook sends the transcript. 105B pulls out the reference, amount, date and the company's own words; **code keeps only what is literally in the transcript**. Each promise is sealed with a hash chain over the transcript ([lib/promise.mjs](lib/promise.mjs)), quoted back word for word in the complaint letter and on the follow-up call.

## Sarvam products used
| Product | What it does in Chaser |
|---|---|
| **Saaras v4** | Your spoken complaint to text, any of 11 languages |
| **Document AI** | Reads the bill or bank SMS screenshot |
| **Sarvam 105B** | Builds the case, choosing only among amounts, account numbers and dates code found; after the call, reads the transcript for the promise, checked by code |
| **Voice Agents** | Places the call in the company's language, with a per-call webhook for the outcome and transcript |
| **Mayura** | Plans, the company's promise and summaries in your language |
| **Bulbul v4** | Reads the plan and "what they promised" aloud in your language |

## Run it
Needs Node 20.11 or newer. No packages to install.

```bash
cp .env.example .env    # add SARVAM_API_KEY; without it Chaser uses a fake Sarvam
node server.mjs vapid   # paste the two keys into .env for phone notifications
node --env-file=.env server.mjs
```
Open http://localhost:8787.

## Languages
Hindi, Bengali, Tamil, Telugu, Kannada, Malayalam, Marathi, Gujarati, Punjabi, Odia and English. `node --env-file=.env tools/lang-check.mjs` checks each one live: translate → speak (Bulbul) → hear back (Saaras).

## Test it
```bash
npm test               # no key or credits needed
```

## How it works on your phone
Chaser is an installable phone app (open it in Chrome or Safari → *Add to Home Screen*).

1. Speak or type the problem, snap the bill, enter the customer-care number, and tap **Hand it to Chaser**. That's it: you can close the app.
2. In the background Chaser reads the bill and makes a plan. A notification asks: **allow Chaser to make this call?** The card lists exactly what it will say.
3. You tap **Allow**. The call is placed by a Sarvam voice agent in the cloud, not on your phone, so your phone is never on hold.
4. The agent saves the complaint reference number; you get a notification.
5. On the promised date Chaser wakes the case and **asks again** before any follow-up call. Every action needs a fresh Allow.
6. It also writes the complaint letter and shows where to escalate (CGRF / ombudsman / appellate authority / consumer helpline 1915). It never files those itself.
7. The case closes only when you tap **Money received**.

By default Chaser only sends notifications. In settings you can ask it to also **call you once with each result**; it never calls you more than that.

Voice agent setup: [docs/AGENT.md](docs/AGENT.md).

## Deploy (Vercel)
Import the repo, add the variables from `.env.example`, create a **private Vercel Blob** store for the project (`BLOB_READ_WRITE_TOKEN`), deploy. Cases are written with conditional writes (etags), so the agent tool, the call-end webhook and the app never overwrite each other. A daily cron wakes due follow-ups.

## Rules it keeps
- Every amount, account number and date comes from your bill, SMS or words; the model can only pick among values the code found.
- Compensation is computed by code from the RBI table, never by the model.
- A promise counts only if its reference, amount and quote appear in the call transcript.
- Each phone has its own random id and sees only its own cases; the webhook needs a fresh secret per call.
- It calls only after you say yes, and only numbers on `CHASER_ALLOWED_NUMBERS`.
- It never pays, never asks for or says an OTP or password, and shows only the last four digits of your account.
- A case closes only when you confirm the money arrived.
