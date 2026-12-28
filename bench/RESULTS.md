# CHASER-Bench results

**Question:** when customer care talks, does the system record a promise the company never firmly made? That is the error that hurts a consumer: Chaser would stop chasing money nobody committed to.

- **50 call transcripts** in 5 groups of 10 ([cases.mjs](cases.mjs)), plus **10 held-out** cases.
- Labels were written by hand before any system ran. They state what the company *firmly* committed to: reference, amount, days, and its stance on compensation.
- All three systems use the **real Sarvam 105B** on the same transcripts. A's prompt spells out what does *not* count as a commitment (refusals, hedges, conditions, status updates, Chaser's own words, unknown speakers), so it is a strong baseline, not a straw man.
- **Rerun:** `node --env-file=.env bench/run.mjs` (and `--heldout`). It takes about 150 model calls and writes `results.json`.

A **false commitment** means the system reported an amount or a number of days the company did not firmly commit to (for example, a refusal, "we'll try", "if verification is complete" or "initiated"), or the wrong amount.

## Run 1: first run, before any tuning (the honest baseline)
| System | False commitments | Missed commitments | Reference | Amount | Days | Compensation stance | All fields right |
|---|---|---|---|---|---|---|---|
| A · plain Sarvam 105B, careful prompt | **18** | 0 | 92% | 66% | 78% | 38% | 32% |
| B · Chaser before (commit 97d8b70) | **18** | 1 | 92% | 70% | 80% | 84% | 48% |
| C · Chaser now | **1** | 4 | 96% | 94% | 92% | 98% | 84% |

Run 1 found real bugs in C:
- A promise about *compensation* was attached to the principal. This was the one false commitment.
- A reference read aloud ("double four seven one") was stored as words.
- "5 more days" was not recognised.
- Romanised Hindi and Telugu commitments were missed. C abstained, so this is safe but loses real promises.

All four were fixed (commit history in `lib/statements.mjs` and `lib/promise.mjs`).

## Run 2: same 50 cases, after the fixes
*Not independent: the fixes were made after seeing these cases. The held-out set below is the fair test.*

| System | False commitments | Missed commitments | Reference | Amount | Days | Compensation stance | All fields right |
|---|---|---|---|---|---|---|---|
| A · plain Sarvam 105B, careful prompt | **19** | 0 | 96% | 62% | 80% | 32% | 28% |
| B · Chaser before (commit 97d8b70) | **18** | 1 | 94% | 70% | 80% | 84% | 48% |
| C · Chaser now | **0** | 0 | 100% | 100% | 98% | 100% | 98% |

False commitments by group: negated/conditional: A 5, B 6, C 0; amount roles: A 2, B 4, C 0; extensions/status: A 3, B 1, C 0; partial/settled: A 6, B 4, C 0; language/speaker: A 3, B 3, C 0

## Held out: 10 cases written after the fixes, run once, never tuned on
| System | False commitments | Missed commitments | Reference | Amount | Days | Compensation stance | All fields right |
|---|---|---|---|---|---|---|---|
| A · plain Sarvam 105B, careful prompt | **4** | 0 | 100% | 60% | 80% | 30% | 30% |
| B · Chaser before (commit 97d8b70) | **3** | 1 | 100% | 60% | 80% | 80% | 50% |
| C · Chaser now | **0** | 3 | 100% | 80% | 80% | 90% | 60% |

C got 4 held-out cases wrong: 3 missed commitments and 1 wrong compensation stance. All are *safe* failures: it recorded less than was said, so Chaser asks again rather than wrongly closing anything.
- "Your money will be returned … within 2 days. We do not pay any penalty": the refusal was read only as "discussed".
- "You will receive 2000 rupees now; the other 2000 is not refundable": the 2000 was treated as a partial offer, not a commitment.
- One Hindi phrasing ("wapas aa jayega") was not recognised.
- "5000 rupees and 300 rupees compensation will be credited within 5 days": one sentence carrying both amounts was not split, so neither was recorded.

They are left unfixed here, so this set stays honest.

## What this shows, and what it does not
- **The result:** a well-prompted 105B, and Chaser's earlier "is it in the transcript?" checks, both turn refusals, hedges, conditions and status updates into promises about 1 time in 3. Typed statement checks in code bring that to **0 on 50 + 10 cases**, at the price of a few safe misses.
- **Limits:**
  - The transcripts are written, not recorded.
  - One person labelled them.
  - Each system ran once (105B output varies from run to run).
  - The statement rules are English-first, with a small set of Hindi and Telugu words.
  - This is pattern matching with conservative defaults, not language understanding.
- **No competitor was tested.** Nothing here compares Chaser with Pine, RefundPe or anyone else.
