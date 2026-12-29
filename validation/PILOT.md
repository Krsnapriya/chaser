# Four commercial questions — validation protocol (not fabricated results)

The built-in lab and any AI persona walkthroughs measure engineering/UX, not consumer demand. The four questions are unresolved until a person or real company has supplied evidence. Use the following narrow validation loop.

| Question | What the current release establishes | Evidence still required | Pilot acceptance proposal (not an observed result) |
|---|---|---|---|
| Can Chaser communicate with real care systems? | 50 synthetic audio assets, archived post-call results, secure durable webhook code and local tests. | One consenting live mock call, then 10 genuine authorized attempts with routing/auth outcomes and end-to-end transcript persistence. | Controlled call completes, >=8/10 eligible real attempts connect and persist, no errors hidden; report all failures and median minutes. |
| Will consumers trust it? | Approval, disclosed data, owner isolation, no arbitrary dialing, explicit money confirmation. | Observe 10 people with real outstanding cases; measure initiation, approval after seeing consent card, withdrawal, reasons, completion and willingness. | At least 6/10 independently initiate and approve under informed consent; report exact n and dissent. Even if met, not proof of PMF. |
| Will companies recognize AI representation? | Disclose AI and limited authority; stop at identity verification; no contract, settlement or credential sharing. | Record whether each genuine permitted company accepts representation, redirects, requests human, refuses, or cannot authenticate. | >=7/10 eligible contacts allow the limited workflow without misrepresentation; audit refusal and handoff. Do not count founder playing a bank. |
| Will people pay enough to cover calls? | Historical estimated ₹46 per case, assumed ₹3.90/min voice + ₹7 other costs. | Randomized genuine price offers ₹79 / ₹99 / ₹149 for a later paid service, no payment collected without an actual service. Record accept/decline separately from actual payments; measure call duration, API usage and support costs for completed cases. | Positive realized contribution at actual collected price after refunds and all variable costs; report conversion and costs. No paid case = no demonstrated commercial viability. |

## Recruitment
Find 10 consenting adults with a genuinely stuck failed payment/refund. Include unsuccessful outcomes. No financial account numbers, OTPs, screenshots or personal identifiers in this research file. Ask for permission separately for recording, quote publication and any live call. Only dial an operator-verified consenting test recipient until real-company permission and authentication routing are established.

## Script (5–8 minutes)
1. What was the most recent delayed refund/payment failure? Amount range, how many days, minutes and previous attempts. What did you postpone and why?
2. Ask them to use the public fictional sample without coaching. Observe whether they correctly understand promised vs received, the outstanding balance and the next action.
3. Show exactly what can be transmitted in a future call. Would they authorize the agent for this case? Yes/no, why? Do not equate verbal interest with adoption.
4. Present one rotated price (₹79/99/149); record acceptance or decline at that price. Do not pretend it is a payment. If actually offering a service, obtain separate permission and record actual receipt only if it occurred.
5. For a consenting test attempt document elapsed time, Sarvam's actual provider call duration, connection, transcript persistence, real-company authority outcome (if applicable), and receipt verified by the consumer. Use separate fields for simulated and real tests.

Anonymous data format: copy pilot-empty.json to pilot-private.json (gitignored); add rows only from real consenting people. Example schema (NOT an observation): `{"id":"P01","consent":true,"daysAvoided":null,"amountDisputed":null,"connectedAndTranscriptPersisted":null,"approvedAfterReview":null,"companyAcceptedRepresentation":null,"actualPriceOffered":null,"priceAccepted":null,"actualCallMinutes":null,"actualCostINR":null,"actualPricePaid":null,"confirmedReceipt":null}`. Null = unknown. Run `node validation/pilot.mjs validation/pilot-private.json`. Do not put the founder's fictional bank call into company acceptance or recovery rates.

## Market positioning
RBI reported 1,334,244 complaints under the Integrated Ombudsman Scheme FY2024–25, +13.55% YoY (https://www.rbi.org.in/scripts/PublicationsView.aspx?id=23441). This is broad problem evidence, not Chaser's TAM, customer count, adoption, or addressable complaint rate. Initial wedge: overdue domestic ATM withdrawals with a clear reversal obligation. Expand only after successful regulated workflow and verified pricing. Chaser is a case-based service, not necessarily a daily subscription.

Cost sensitivity: expected variable cost = ₹7 + ₹3.90 × call minutes, using repository's historical price assumptions. At ₹99, 10 min costs ₹46, contribution ₹53 before GST, support, acquisition, retries, refunds and storage; 30 min costs ₹124, contribution −₹25. Recheck pricing before publication. No commercial verdict until actual minutes and actual willingness to pay are measured.
