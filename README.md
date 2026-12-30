# Chaser

▶ **[Watch the 2-minute demo on YouTube](https://youtu.be/AqJiqaxwc4k)** · [Live app](https://chaser-drab.vercel.app) · [Simulation Lab](https://chaser-drab.vercel.app/lab.html) · [Transactions](https://chaser-drab.vercel.app/history.html)

[![Chaser demo video](https://img.youtube.com/vi/AqJiqaxwc4k/hqdefault.jpg)](https://youtu.be/AqJiqaxwc4k)

**A closed complaint is not a paid complaint.** Chaser is a phone agent that tracks exactly what a company still owes you, and why, even after customer care says the case is closed.

You tell Chaser about a failed ATM withdrawal, a stuck refund or a wrong bill, in any of 10 Indian languages or English. It works out what you're owed. After you say yes, a Sarvam voice agent phones the company in the company's language and comes back with a checked record of what they *actually* committed to. Chaser then keeps each debt open until **you** confirm the money arrived.

**Live:** https://chaser-drab.vercel.app
Built for the Sarvam AI Year-End Hackathon, **Stop Procrastinating** track.

## Status (30 Dec 2026)

Submitted to the Sarvam Year-End Hackathon on 29 Dec. Since then nothing in the product has changed; see `evidence/REAL_CALL.md` for the first real call and its two fixes, and the Simulation Lab for the 50 voiced calls (each now opening with a customer-verification step) and the auto-playing OTP approval demo.

## The core: obligation reconciliation
Every case is split into separate debts, each with what is owed, promised, received and still open ([lib/obligations.mjs](lib/obligations.mjs)).

| Debt | Owed | Their words | Received | Open |
|---|---|---|---|---|
| Your ₹5,000 (ATM gave no cash, 20 Dec) | ₹5,000 | "will be reversed within 3 days" | ₹5,000 on 2 Jan | ₹0 |
| RBI compensation (T+5, ₹100/day) | ₹800, frozen on 2 Jan | "We cannot give any compensation" | ₹0 | **₹800** |

How each debt is handled:
- **Statements are typed by code, not by the model** ([lib/statements.mjs](lib/statements.mjs)). Every company sentence is one of: commitment, refusal, "we'll try", conditional, status ("initiated"), partial offer, "already paid", extension, or contradiction. Only commitments count, and Chaser's own words never do. If speakers aren't labelled, Chaser records nothing.
- **Amounts have roles:** debited, offered, promised, refused, credited. "Original debit ₹5,000, but only ₹500 is refundable" is a ₹500 offer, never a ₹5,000 promise.
- **Separate clocks.** The RBI deadline is fixed by the transaction date. "Please allow another 7 days" adds a new date and never resets the RBI one. Missed promises are counted.
- **Only you close a debt.** The company saying "it's done" closes nothing. Getting your principal back doesn't close the compensation. Compensation stops growing on the day the money came back.
- **Follow-ups chase only what's open.** They quote the company's words from the last call, and the agent asks targeted questions: approved or only under review? principal or compensation? the exact credit date?
- **RBI rules in code** ([lib/rights.mjs](lib/rights.mjs)). These come from the *RBI (Digital Payments – Customer Protection) Directions, 2026* (RBI/DPSS/2026-27/484). Chaser claims the ₹100/day only where the rule credits the account holder (ATM). For a UPI P2P transfer, para 4.4 pays the penalty to the beneficiary, so Chaser asks only for the money back. This is a literal reading of the rule, not legal advice.
- **Every promise is sealed** with a hash chain over the transcript (tamper-evident, not tamper-proof).

## Measured: CHASER-Bench ([EVIDENCE.md](EVIDENCE.md))
All runs use the **real Sarvam 105B**. A *false commitment* means recording money or a date the company never firmly committed to.

**Latest blind test (v7).** 40 new cases written by an agent that never saw Chaser's code, frozen by hash before any run, 3 runs, on the real Sarvam 105B:

| | False commitments | Recall | F1 |
|---|---|---|---|
| Plain Sarvam 105B | 11–12 / 40 | 1.00 | 0.83–0.85 |
| **Chaser** | **3 / 40** | 0.85 | **0.85** |

About **4× fewer false money commitments, at the same F1** (paired p ≤ 0.022 in every run).

Across all five fresh blind sets (v3–v7, 15 runs), Chaser made 1–4 false commitments in 40 every time, against 11–16 for plain 105B. Its F1 was higher on two sets, lower on two, and level on v7. EVIDENCE.md reports every run, including the losses.

The v3 table:

| | False commitments | Precision | Recall | F1 |
|---|---|---|---|---|
| Plain 105B, careful advocate prompt | 12–13 / 40 | 0.59–0.61 | 1.00 | 0.75–0.76 |
| **Chaser** | **1–3 / 40** (2–3 when one model error is counted) | 0.83–0.94 | 0.79 | **0.81–0.86** |

Chaser still misses about 1 in 5 committed amounts. Its rules were tuned on an earlier blind set while the plain prompt was not tuned, and no ablation was run. When it misses a promise, then it keeps the case open and asks again. On an earlier blind set, before fixes, its F1 was *lower* than plain 105B's (0.56 vs 0.72). We report that too. An audio round trip (Sarvam TTS → Saaras → Chaser) kept the same false-commitment rate. EVIDENCE.md also covers the audio test, the costs and the limits: the transcripts are AI-written, no real call has been completed yet, and no competitor was tested.

## Sarvam products used
| Product | What it does in Chaser |
|---|---|
| **Saaras v4** | Your spoken complaint to text, any of 11 languages |
| **Document AI** | Reads the bill or bank SMS screenshot |
| **Sarvam 105B** | Builds the case, choosing only among amounts, account numbers and dates code found; after the call, suggests the reference and the company's committing sentence, which code then types and checks |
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
