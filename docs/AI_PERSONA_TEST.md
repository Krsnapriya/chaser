AI persona walkthroughs — simulated by an AI agent, not real users. Date 2026-12-29.

# Chaser: AI persona usability test

These are five **AI personas played by one AI agent**. They are not real users. The agent used plain HTTP only (curl, no browser), about 25 requests. It placed no phone calls and submitted no phone numbers. The only "call" it ran was the built-in sample, which the server labels `sample call: replays a written call script with a fictional bank, not a real call` and records as `"phone": "sample"`.

## What the site returned (shared evidence)

- `GET /` gives a 302, then the PWA page. The static hero reads: "A closed complaint is not a paid complaint." The sample box first says "Replays a real recorded test call." Once `/api/status` comes back (`"sampleKind":"script"`), app.js swaps that text for "Plays a written call with a fictional bank that dodges… No one is dialled; this is not a real call."
- `GET /api/status` → `{"fake":false,"calls":true,"push":true,"allowlist":1,"store":"blob","sample":true,"sampleKind":"script"}`
- Every API call needs an `x-chaser-owner` header holding 32 hex characters (a random ID kept in localStorage). Without it the API answers `{"error":"Open Chaser from its page."}`. There is no login.
- `POST /api/sample {"language":"hi-IN"}` → `"Sample case started. Chaser is reading the bank SMS."` (English). The case text is in Hindi: "20 दिसंबर को ATM से पैसे नहीं निकले… ₹5,000 कट गए…"
- Within about 7 s: `rights checked: ₹300 due` → `plan ready` → `permission asked`. The plan is **in English, even for Hindi and Telugu users**: "I'll call Sunrise Bank customer care … ask for a reversal of ₹5,000 … ₹300 compensation: 3 days past the RBI deadline at ₹100 a day. I won't share any OTP or password … Shall I go ahead?"
- Rights: `allowedDays 5, deadline 2026-12-25, asOf 2026-12-28, daysLate 3, compensation 300`. The test ran on 2026-12-29, so `asOf` is one day stale. Counted to today, it would be 4 days late and ₹400.
- `POST /api/case/:id/allow` → the sample script plays. The bank says "already been resolved" → "We will try…" → "₹4,500 approved" → "full ₹5,000 … within three calendar days" → "Compensation is not applicable." Final state: `waiting`, promise sealed `CMP4471`, due `2027-01-01`. Principal: `promised 5000, received 0, open 5000`. Compensation: `stance "refused"`, still `open 300`. Total open: **₹5,300**.
- `POST /api/briefing` (hi-IN) → "एक मामला खुला है। सनराइज बैंक, ₹5,000: 2027-01-01 तक प्रतीक्षा…" The **₹300 the bank refused is left out of the spoken summary**.
- `GET /lab/results.json` → 50 synthetic scenarios, 50 executed, 0 blocked. Chaser: precision 1.0, recall 0.913, 0 false commitments, 2 missed. Plain 105B: precision 0.767, recall 1.0, 7 false commitments. The page has the banner "SYNTHETIC: FICTIONAL COMPANIES · AI-WRITTEN DIALOGUE · SYNTHETIC VOICES". The pipeline names Bulbul and Saaras, but `usage` shows `"tts":0,"stt":0,"chat":2` and `costINR 0.1`, so this run was replayed from cache.

## 1. Ramesh, 58, retired, Hindi-first: ATM kept ₹5,000

- **What he tried:** opened `/`, tapped "▶ Try the sample case: no phone needed" (`POST /api/sample`, hi-IN), opened his case, tapped Allow, asked "🔊 What's pending?" (`/api/briefing`).
- **First 30 s:** The sample is *his exact problem* (ATM, ₹5,000), and the case text is in Hindi, so he feels understood. "Never pays, and never asks for an OTP, PIN or password" reassures him.
- **Confused or blocked:** Every label is English ("Hand it to Chaser", "Your cases", "Allow Chaser to make this call?"). So are the banner ("Sample case started…") and the whole plan ("Shall I go ahead?"). He has to say yes to a paragraph he cannot read. The term "RBI compensation" with "₹300 due" is unexplained, and he cannot tell it is *extra* money. The spoken Hindi briefing says only ₹5,000 is pending and drops the ₹300.
- **Trust or let it call:** He would let it call only if his son read him the plan. Hearing the briefing in Hindi helped the most.
- **Fix:** Render the plan, permission prompt and banners in the user's chosen language (the Hindi `local` text already exists for the briefing). Include the open compensation in the briefing.

## 2. Divya, 27, engineer, Telugu/English: e-commerce refund ₹2,499, sceptical of AI

- **What she tried:** read the page and app.js, ran the sample in te-IN, opened the transcript (`/api/case/:id/transcript`), read the Lab and results.json.
- **First 30 s:** She gets the idea right away: "'Resolved' … Not money." She likes the Lab numbers (0 false commitments against 7 for plain 105B).
- **Confused or blocked:** The only sample is a bank ATM case. Nothing shows an e-commerce refund, though the hero claims "a stuck refund or a wrong bill". The Telugu case still gets an English plan. In the transcript, Chaser says "calling for your customer". She wants to see *her* name and what personal data gets spoken. The sample box first says "Replays a real recorded test call", then changes to "this is not a real call". She notices the flip and it raises a flag for her. results.json shows `tts:0, stt:0`, which suggests cached audio, and she wonders whether the voice pipeline really ran.
- **Trust or let it call:** Not yet for a real merchant. She would try it after seeing an e-commerce sample and a "what Chaser will disclose about you" line.
- **Fix:** Add a second sample (marketplace refund) and a "What Chaser will say about you" list before Allow. Make the static sample text match `sampleKind` so it does not flip.

## 3. Farhan, 34, shop owner, phone only, impatient: UPI double debit

- **What he tried:** loaded `/` on a phone (main max-width 600px), looked for UPI, ran the sample.
- **First 30 s:** "Tell Chaser in your language about a failed ATM or UPI payment" so UPI is covered. Then the page spends a hero, three state cards, a sample box and a trust list before "Your problem" appears.
- **Confused or blocked:** No UPI or double-debit example. "Customer care number (test numbers only)": he doesn't know any test number, so the real flow is blocked for him (`allowlist:1`). The sample finishes with a promise due 2027-01-01 and status `waiting`, then nothing happens. He wanted it settled now.
- **Trust or let it call:** He would allow it, since it is fast (plan in about 7 s), but he can't use it for his own case during the hackathon.
- **Fix:** Put "Your problem" plus a mic button at the top on mobile. Say plainly that real calls are disabled for the public during the hackathon instead of asking for a number he cannot have.

## 4. Hackathon judge, 3 minutes

- **What they tried:** `/`, the sample (finished in about 1 min), the transcript, `/lab.html` and results.json.
- **First 30 s:** A clear thesis ("A closed complaint is not a paid complaint"), a real evasive-bank script, and a ledger that keeps ₹5,300 open after the bank says "resolved". That is memorable.
- **Confused or blocked:** It takes about 10 s and a tap on Allow before anything happens, and progress shows only through 4 s polling. The Lab's 50/50 synthetic results and precision 1.0 vs 0.767 are strong, but the Lab is a header link the judge may skip. The `usage` stt/tts of 0 in results.json weakens the claim "Every line is spoken by Sarvam Bulbul" for this run. The stale `asOf` (₹300 rather than ₹400 today) is the kind of detail a judge catches.
- **Verdict:** A strong contender. The obligation ledger and the RBI computation done in code are the differentiators.
- **Fix:** After the sample ends, show a one-line result card: "Bank said resolved → Chaser kept ₹5,300 open; 105B would have closed it" with a link to the Lab. Compute `asOf` from today.

## 5. Bank compliance officer: safety and honesty

- **What they tried:** `/api/status`, the trust list, the case JSON (`rights.source`), the transcript and the Lab disclaimer.
- **First 30 s:** The safeguards are good: it asks permission before every call, says "won't share any OTP or password, and I won't agree to pay anything", quotes promises word for word with a read-back ("They said yes when Chaser read it back"), and cites `RBI/DPSS/2026-27/484` with a URL. The agent opens with "I am Chaser, an AI assistant", so it discloses that it is AI.
- **Confused or blocked:** `"calls":true` in production with only a soft "test numbers only" note. The officer wants it shown that the allowlist is enforced server-side. Identity is a random localStorage ID sent as `x-chaser-owner` with no login. Anyone holding that ID can read the case, including account `••5678`. There is no visible statement of consent or authority to act on the customer's behalf when calling a bank, and no data-retention notice (there is a "Delete" button). The compensation rule is presented as fact; the officer would verify the cited direction independently.
- **Trust:** Acceptable as a demo. Not acceptable for real customers until it has authentication and a consent and authority record.
- **Fix:** Add a visible privacy and consent panel (what is stored, for how long, who can see it, the authority statement read out to the bank). State that the call allowlist is enforced server-side.

## Top 5 fixes (ranked across personas)

1. **Localise the plan, the permission prompt and the banners** into the user's chosen language. Today a Hindi or Telugu user approves an English paragraph (Ramesh, Divya, compliance).
2. **Keep money summaries consistent and current:** include the open/refused ₹300 compensation in the spoken briefing, and compute `asOf` from today (₹400 on 12-29, not ₹300) (Ramesh, judge, compliance).
3. **Add a post-sample result card that links to the Lab:** "Bank said resolved → Chaser kept ₹5,300 open; plain 105B made 7 false commitments" (judge, Divya).
4. **Add more samples (UPI double debit, e-commerce refund)** and move "Your problem" plus the mic higher on mobile. Replace the "test numbers only" field with an honest "real calls off during the hackathon" note (Farhan, Divya).
5. **Add a privacy, consent and authority panel:** what is stored and who can read it (only the owner ID guards it today), the authority statement given to the bank, and server-side allowlist enforcement. Also make the static sample text match `sampleKind` so it doesn't flip from "real recorded" to "not a real call" (compliance, Divya).
