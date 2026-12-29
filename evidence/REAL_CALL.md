# First real call: 29 Dec 2026, 9:00 pm IST

One consented test call from the Sarvam Voice Agent (080 6427 2179) to the tester's own phone. The tester played a fictional bank ("Sunrise Bank"). The transcript is exactly what Sarvam returned (`real-call-2026-12-29.json`).

**What happened on the call:** Chaser introduced itself as an AI assistant, explained the failed ₹5,000 ATM withdrawal, asked for the reference, amount and date, and cited the RBI rule (T+5, ₹100 a day) to ask for ₹400 compensation. The "bank" first hedged ("most likely today evening"); Chaser pushed for an exact date, read the terms back ("reference B 7 4 6, 5 thousand 400 rupees ... Is that correct?"), got "Yes", and said goodbye. One call, no redial.

**What the live system did, honestly:** it stored the outcome but recorded no promise. Two real bugs, both found only by this call:
1. Sarvam sends the transcript as a JSON *string* of `{role: agent|user, en_text}` turns. Chaser expected an array with `content`, so it read nothing.
2. "5 thousand 400 rupees" was read as ₹400.

**After the fix (same transcript, re-run):** type `confirmed`, ₹5,400 promised, reference B746 (heard, unverified), confirmed by "Yes.", and the hedge "most likely today evening" classed as tentative. The case stays open until the money arrives. Two regression tests were added.

This is a single test call with a role-played bank, not a real bank and not a recovered refund.

## Authentication handoff (added 29 Dec, after the call)
If the company asks for verification during a call, Chaser now detects it from the transcript with fixed rules (`lib/auth.mjs`, 7 tests):
- OTP or verification code → case pauses, the customer verifies through the bank's official channel. Chaser never collects or repeats it.
- UPI PIN, CVV, password, card number → refused.
- "Speak to the account holder" / "visit the branch" → handed back to the customer.
- "We can't deal with an AI or third party" → complaint route.
- Registered mobile, date of birth, etc. → only the approved scope (account ending and transaction reference).
Any code said aloud after "OTP/PIN/code" is redacted before the transcript is stored.
**Not built:** pausing a live call and resuming it after the customer verifies. That depends on telephony features we have not verified, so the case resumes with a new call the customer approves.
