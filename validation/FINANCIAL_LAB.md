# Proactive financial resolution — 0.3
## Run
```sh
npm test
CHASER_FAKE=1 npm start
```
Visit http://localhost:8787/history.html (also linked from home and the voice lab).
## Jury walkthrough (~90 seconds)
1. Choose SBI / P01. Fictional date is 2 Jan 2027. Read the entire transaction history (55 records), not a single hand-entered complaint. The 25 Dec ATM debit is supported by synthetic failure evidence; T+5 ends 30 Dec, so 3 days of delay at ₹100/day means ₹300 alongside ₹5,000 principal.
2. Click its transaction to inspect source, reference, deadline and unmatched credit. Review action; approve the simulated call. Its displayed company dialogue is written, not a Sarvam call.
3. Advance past the promise if desired; the outstanding amount remains, and the next scripted follow-up requires approval. Or add a linked principal credit. The synthetic clock advances to the promised date, so ATM compensation accrues until principal is received. It remains open until a separate matching compensation credit arrives.
4. Switch profiles: P04 partial refund, P05 already-reversed refund, P07 within TAT, P08 same-value unrelated credit, P10 unknown ATM outcome. P10 requires confirmation. P06 normal repeated purchase has no complaint.
5. Recurring pattern: three Stream plan payments. The agent observes repetition but does not assume a subscription, fraud or unwanted charges.
6. Open the existing Voice Simulation Lab to listen to 50 separately archived Sarvam-generated synthetic recordings. These are fictional entities, not conversations with named banks. The existing case workflow is where the controlled real Sarvam test call happens (operator-verified test number only).
## Data connection: actual imports today
- Paytm's official consumer help describes PDF and Excel exports: https://paytm.com/blog/payment-gateway/a-simple-guide-to-downloading-your-paytm-upi-statement/
- PhonePe's terms explain the in-app History and issuer statement route: https://www.phonepe.com/terms-conditions/upi/app/
- Merchant APIs are not general consumer history APIs. Do not ask for payment-app credentials, OTP, PIN, session cookies, or enable scraping.
- Export Excel from Paytm and Save As CSV after mapping the template. For PhonePe, use a redacted bank statement export or transcribe relevant lines from its History. Native XLSX, PDF and vendor-specific automatic mappings are not implemented here. The local importer accepts explicitly normalized CSV only. Raw CSV remains in tab memory and is not sent to the server, AI, or localStorage. Clear or reload removes it. Dates must be ISO and amounts in INR. Use reference/originalRef only if evidence really identifies the reversal transaction. 
- Production continuous access requires an approved integration and lawful consent. RBI AA (Account Aggregator) framework routes consented data between participating entities including regulated FIUs; do not present Chaser as a registered FIU. See https://rbi.org.in/scripts/BS_ViewBulletin.aspx?Id=20260
- A statement is not a full record of merchant delivery, recipient credit, refund approval or mandates. This version asks for confirmation and will not automatically dial or cancel anything using imported history. Draft text can be copied locally.
## Measured fixture regression (not independent scientific or market evidence)
50 profiles × 5 bank groups; 2,770 synthetic records: 2,605 debits, 165 credits; 30 actionable targets, 5 confirmation, 5 monitor, 5 matched, 2,560 ordinary. All 50 target labels matched in deterministic tests, with no unexpected actionable fixture. 50 recurring patterns. The scenarios and engine are authored together, so this measures functionality only; there is no fresh 105B comparison, independent held-out set, real bank records, actual cash recovery or user adoption evidence.
## Remaining gates
- Real transaction history feeds, native spreadsheet and PDF import, institution-specific status or refund evidence, account authentication, recurring mandate cancellation, real case handoff from reviewed imported records and live reconciliation are not implemented. Simulation state is tab-local.
- Browser visual smoke blocked: Chromium wrapper exists but binary missing. HTTP serving and Node tests passed. Run `node validation/history-ui-smoke.mjs` with working Playwright/Chromium locally. Existing live site untouched. No automatic real call or live account linkage.
- UI approval is simulated. Scripted bank responses are not the 50 cached Sarvam recordings. The previous controlled call workflow remains available and requires its own end-to-end test.
- The original RBI rule calculation uses calendar dates. For this lab only ATM compensation is asserted (for confirmed failures and post-24 Dec 2026 transactions); other claims are conservative, and merchant promises need due-date evidence. RBI source: https://rbi.org.in/scripts/NotificationUser.aspx?Id=13807&Mode=0 
