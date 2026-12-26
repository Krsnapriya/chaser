# Chaser

Tell Chaser what went wrong with a bill, in any of 10 Indian languages or English, and show it the bill. It works out the case, reads its plan back to you, and after you say yes it phones customer care for you, saves the reference number and follows up on the promised date.

Built for the Sarvam AI Year-End Hackathon, **Stop Procrastinating** track.

## Sarvam products used
- **Saaras v4** — your spoken request to text (`lib/sarvam.mjs: transcribe`)
- **Document AI (Sarvam Vision)** — reads the bill (`readDocument`)
- **Sarvam 105B** — builds the case (`chatJSON`, `lib/case.mjs`)
- **Bulbul v4 flash** — reads the plan aloud (`speak`)
- **Mayura** — the plan in your language (`translate`)
- **Voice Agents** — places the call (`startCall`); the agent saves the reference through `/api/agent/reference`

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
Import the repo, add the variables from `.env.example` (including `KV_REST_API_URL` / `KV_REST_API_TOKEN` from Vercel Storage → Upstash), deploy. A daily cron wakes due follow-ups.

## Rules it keeps
- Every amount and account number comes from your bill or your words; the model can only pick among values the code found.
- It calls only after you say yes, and only numbers on `CHASER_ALLOWED_NUMBERS`.
- It never pays, never asks for or says an OTP or password, and shows only the last four digits of your account.
- A case closes only when you confirm the money arrived.
