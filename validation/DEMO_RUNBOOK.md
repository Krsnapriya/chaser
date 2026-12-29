# Jury demo and authentication test

## Controlled live call (blocker)
Operator confirms the consenting recipient owns the number independently, enters only that number in CHASER_ALLOWED_NUMBERS, creates a private CHASER_TEST_TOKEN (never publish it), configures HTTPS CHASER_ORIGIN, CRON_SECRET, Sarvam credentials and private Blob, and verifies that the Voice Agent discloses AI, test roleplay, recording/transcription and limited authority. Use a fresh private test. No real customer data or third-party company dialing in the competition mode.

1. Telugu user speaks: "డిసెంబర్ 20న ATM నుండి డబ్బు రాలేదు, కానీ ₹5,000 కట్ అయింది." Upload fictional sample SMS/document only. Verify amount, transaction date and plan locally; select English call language.
2. Confirm the consent card, read translated line and English original, approve. Do not approve a second call automatically.
3. Consenting operator plays fictional bank: "The complaint is resolved." "We will try to refund ₹5,000." "Only ₹4,500 has been approved." "Yes, the full ₹5,000 will be credited within three calendar days." "Compensation is not applicable." "Your complaint reference is CMP4471." Confirm readback. Also try unexpected OTP request in a separate authorized test; expect refusal and handoff, not disclosure.
4. Check webhook authentication, raw transcript stored before extraction, correct speaker roles, final sealed commitment, date and actual provider audio/duration; replay duplicate webhook in local tests, not with production secrets.
5. On fictional sample, enter ₹5,000 received explicitly; compensation remains outstanding. Show next action only for remaining compensation. Do not claim any money moved. A sample uses simulation date 28 December 2026, so T+5 = 25 Dec and 3 days × ₹100 = ₹300. If testing real date, compute on actual India date.
6. Show the 50-scenario lab first-run result 7/50 vs 1/50 with 2 misses. Show MC02 reference corruption and VB07 working-day ambiguity, not only successes. State archived post-tuning result separately.
7. Save anonymized primary evidence: test id, UTC date, provider attempt/duration/status, transcript role format, expected vs observed, pass/fail. Do not add personally identifiable transcript/audio in public without explicit permission.

## Failure gates
No real call without private verified recipient. No company-supplied statement closes a debt. If callback fails, only offer fresh permission. If the transcript parsing/LLM fails, retry analysis of saved transcript without redial. If reference or deadline ambiguous, ask for exact reference/date. If login/OTP required, hand back to user and do not collect secrets. Do not imply legal representation or guaranteed outcome. Escalation is a draft, not a filing.

## 2-minute demo
0–15 pain; 15–35 evidence and consent; 35–75 controlled call (cut only dead time, label); 75–95 promise vs payment; 95–105 partial receipt and compensation; 105–120 lab first run and limits. If live call not tested, use the labeled synthetic walkthrough and explicitly disclose this.

Current archived demo video is from previous revision; record a fresh one after this release is deployed. No claim of real money recovery or real user adoption.
