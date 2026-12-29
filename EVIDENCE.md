# Chaser: evidence, measured 28 Dec 2026

What we can prove, how we measured it, and what we can't prove yet. Every number links to a file in `bench/` that you can rerun.

## The question

When a company's customer care talks to an AI agent acting for a customer, does the agent record what the company **actually** committed to? Or does it record a hedge, a condition, a refusal or a status update as a promise of money?

The costly error is a **false commitment**: recording money or a date the company never firmly promised. Chaser then stops chasing, and the customer waits for money that isn't coming.

## Systems compared, all on the same live Sarvam 105B

| | System |
|---|---|
| A | Plain Sarvam 105B with a careful consumer-advocate prompt, no checks |
| B | Chaser before obligation reconciliation (commit 97d8b70) |
| C | Chaser now: 105B plus typed company statements, amount roles, company-only lines and a speaker check (`lib/statements.mjs`, `lib/promise.mjs`) |

## Datasets and how they were kept clean

| Set | Cases | Written by | Frozen | Status |
|---|---|---|---|---|
| Dev | 50 | us, before any run | commit a678b6b | used for tuning |
| Held-out v1 | 10 | us | commit a678b6b | run once, then spent |
| Held-out v2 | 40 | a separate AI agent that was never shown Chaser's code | sha256 `da7dc3d53f952341…`, committed before any run | run 3×, then **used for tuning** (spent) |
| Held-out v3 | 40 (20 firm, 20 traps) | a separate blind agent, new wording, new tickets | sha256 `4fc9557aaa3018fc…`, committed **before** being run, after the v2 fixes | run 3×, **never tuned on** |

The git history shows the order: v2 frozen, v2 run, the fixes committed and named as coming from v2 failures, v3 frozen, then v3 run.

## Results, text transcripts (3 runs each, all runs reported)

**Held-out v7: the latest result, and the one we report.** Classifier at commit 56dfa3b, with read-back confirmation and two-key acceptance added. 40 blind cases, 12 of them multi-turn with Chaser reading the terms back. Frozen by sha256 `95218c2c4ce0c7e1…` before running.

| | False commitments per run | Precision | Recall (amounts) | F1 |
|---|---|---|---|---|
| A plain Sarvam 105B | 12, 12, 11 of 40 | 0.71–0.74 | 1.00 | 0.83–0.85 |
| **C Chaser** | **3, 3, 3 of 40** | 0.85 | **0.85** | **0.85** |

- **Paired McNemar test, A vs C.** A alone made a false commitment in 9–10 cases per run, C alone in 1. p = 0.012–0.022.
- **Recall rose from 0.65–0.70 on v6 to 0.85.** C lost the amount or the date on 3 of 20 firm cases. F1 is now level with the plain model, and false commitments are about 4× fewer.
- **C's 3 false commitments:**
  - **h7-13:** "call you back within 24 hours" read as a refund deadline, the same gap as h6-36.
  - **h7-31 and h7-38:** a plain yes to the read-back, followed by "not approved yet, still pending" or "I can't promise". The read-back check looked for only some kinds of taking-back. Fixed after this run, with a regression test, so **v7 is spent for that part.**

**Held-out v6 (classifier at commit 1d3685d, after fixing the v5 gaps, before read-back), 40 blind cases frozen by sha256 `744afe5944eb89c8…` before running:**

| | False commitments per run | Precision | Recall (amounts) | F1 |
|---|---|---|---|---|
| A plain 105B | 13, 14, 15 of 40 | 0.67–0.71 | 1.00 | **0.80–0.83** |
| C Chaser | 3, 3, 3 of 40 | 0.87 | 0.65–0.70 | **0.74–0.78** |

- **Paired McNemar test, A vs C.** A alone made a false commitment in 11–13 cases per run, C alone in 1. p = 0.002–0.006.
- **C lost the amount or the date on 6–7 of 20 firm cases.**
- **C's 3 false commitments:**
  - **h6-02:** a Hinglish compound amount, "teen hazaar do sau chaalis", read as 3000.
  - **h6-30:** a romanised-Telugu condition, "confirm chesthe, appudu", missed.
  - **h6-36:** a promised callback "within 48 hours" read as a refund deadline.

**What the tuned sets show (C only, same classifier):**

| Set | F1 |
|---|---|
| dev | 1.00 |
| v2 | 0.84 |
| v3 | 0.87 |
| v4 | 0.90 |
| v5 | 0.98 |
| **v6 (fresh)** | **0.74–0.78** |

The gap is the honest measure of overfitting. Each round of fixes closes the cases it saw, and new wording still slips through.

**The conclusion that survives every blind set (v3, v4, v5, v6, 12 runs):**
- Chaser made **1–4 false commitments in 40** in every run; plain 105B made **12–16 in 40**. The paired test is significant in every run.
- Chaser's F1 was higher on v3 and v4 and lower on v5 and v6.
- Chaser's design choice is to say "not firm, ask again" rather than record a promise it can't support. That costs recall, roughly a third of firm commitments on fresh wording.

**Held-out v5 (commit 4eca053, with typed deadlines; now spent: its failures were fixed afterwards), 40 blind cases frozen by sha256 `5dfc131bfde90927…` before running:**

| | False commitments per run | Precision | Recall (amounts) | F1 |
|---|---|---|---|---|
| A plain 105B | 14, 15, 16 of 40 | 0.70–0.72 | 1.00 | **0.83–0.84** |
| C Chaser | 4, 4, 4 of 40 | 0.85 | 0.65 | **0.74** |

- **Paired McNemar test, A vs C.** A alone made a false commitment in 12–13 cases per run, C alone in 1–2. p = 0.002–0.013.
- **On this set Chaser's F1 is lower than plain 105B's.** It still makes far fewer false commitments, but it missed the amount or the date on 9 of 26 firm cases.
- **C's 4 false commitments show three gaps in the design, not just parsing:**
  - A **retraction in a later turn** doesn't cancel an earlier firm line ("Actually sir, I take that back… I cannot commit").
  - **Reported speech** isn't recognised ("Sir, you are saying 1960 within 2 days, but…").
  - A **Hindi-script condition** isn't recognised ("जांच पूरी होने के बाद ही", only after the check is complete).
- These gaps are reported here, **not fixed and rerun on the same set.**

**Across the three blind sets on recent code (v3, v4, v5):**
- Chaser's false commitments were **1–4 of 40** every run, against **12–16 of 40** for plain 105B.
- F1 was higher on v3 and v4 and **lower on v5.**
- The claim we stand behind is fewer false money commitments. "Better overall" depends on the set.

**Held-out v4 (commit c40a968, before typed deadlines), 40 blind cases frozen by sha256 `31664325239edee8…` before running:**

| | False commitments per run (95% Wilson, n=40) | Precision | Recall (amounts) | F1 | Abstained |
|---|---|---|---|---|---|
| A plain 105B | 15 (24–53%), 16 (26–55%), 15 (24–53%) | 0.60 | 1.00 | 0.75 | 13% |
| C Chaser | 2 (1–17%), 2 (1–17%), 1 (0–13%) | 0.94–1.00 | 0.76 | 0.84–0.87 | 55–58% |

- **Paired exact McNemar test, A vs C.** A alone made a false commitment in 13–14 cases per run, C alone in 0. p ≤ 0.0002 in every run. No model errors occurred.
- **C's false commitments are h4-25 and h4-40.** h4-25 is a "2–3 days" range read as 3 days. h4-40 is a hedge read as firm.
- **C misses the amount or the date on 8 of 21 firm cases.** The misses are "24/48 hours", weekday or calendar dates, and phrasings with no firm cue.

This replicates the v3 result. Typed deadlines were added afterwards, partly because of h4-25, so v4 is now spent.

**Held-out v3, the clean test** (measured on the classifier from commit b812af2, before the later regression fixes):

| | False commitments per run (95% Wilson interval, n=40) | Precision | Recall (amounts) | F1 | Abstained |
|---|---|---|---|---|---|
| A plain 105B | 12 (18–45%), 13 (20–48%), 13 (20–48%) | 0.59–0.61 | 1.00 | 0.75–0.76 | 20–23% |
| C Chaser | 1 (0–13%), 2 (1–17%), 3 (3–20%) | 0.83–0.94 | 0.79 | 0.81–0.86 | 53–58% |

- **Paired exact McNemar test, A vs C, per run.** A made a false commitment where C didn't in 11, 11 and 10 cases. C made one where A didn't in 0 cases. p ≈ 0.001, 0.001 and 0.002.
- **The three runs are repeats on the same 40 cases, not 120 independent cases.** That's why each run gets its own interval. The worst C run and the best A run overlap slightly at the edges.
- **Run 1's "1/40" is luck.** In that run, case h3-31 hit a model error ("105B did not return JSON") and was scored as an abstention. In runs 2 and 3 Chaser made a false commitment on the same case. Read C as **2–3 of 40**.
- **Recall by field.** The 0.79 counts amounts only. In each run, Chaser lost the amount or the days on 6 of the 20 firm cases.
- **This is not a controlled comparison.** C's rules were tuned on v2 failures, and A's prompt was not tuned at all. No ablation was run, so a stronger prompt for A, one carrying the full labelling rules, is untested.

**Held-out v2, before the fixes.** These are the honest first-contact numbers.

| | False commitments (3 runs) | Pooled | Precision | Recall | F1 |
|---|---|---|---|---|---|
| A | 19, 19, 20 of 40 | 58/120 = 48% (40–57%) | 0.56–0.57 | 1.00 | 0.71–0.73 |
| B | 17, 17, 18 of 40 | | 0.50–0.52 | 0.75 | 0.60–0.61 |
| C | 4, 4, 4 of 40 | 12/120 = 10% (6–17%) | 0.75 | **0.45** | **0.56** |

On first contact Chaser was **worse than plain 105B on F1**. It avoided false promises mostly by staying silent.

We read the v2 failures and fixed four general causes:
- money said in words ("five thousand", "paanch hazaar", "2.5k", "one lakh");
- double negatives;
- Hindi and Telugu firm phrasing;
- a refusal of "the rest" erasing a firm partial promise in the same sentence.

Recall on v2 rose to 0.85, but v2 is now spent. **The v3 table above is the result we stand behind.**

**Precision and recall definitions.** A positive is the system recording a committed amount. It is correct only if the amount equals the label. Recall counts every labelled amount the system did not record exactly as a miss. Abstained means no amount and no days recorded. Script: `bench/metrics.mjs`.

**Remaining v3 failures, run 1, left unfixed on purpose:**
- **h3-30:** one false commitment, on a romanised-Telugu hedge.
- **6 missed commitments:**
  - a plain English sentence with no cue word;
  - Telugu script;
  - a double negative phrased in a new way;
  - an amount next to a compensation line;
  - days given as "24 hours";
  - Hinglish days.

Chaser's checks are pattern rules on top of the model. New wording will break them, and v3 shows it does, at a lower rate than the model alone.

**What "abstained" costs.** When Chaser records no firm promise, the case stays open and the next call asks the targeted question: "Is the refund approved, or only under review? On what date?" That is what `followUpBrief` does. We have **not** measured how often that question recovers the promise (see limits).

## Results, audio round trip (40 v2 cases, no phone calls)

**How it works.** Each company line was spoken by Sarvam TTS, transcribed by Saaras v4, rebuilt into a transcript and given to A and C. This ran before the recall fixes.

Two voices were tested: production Bulbul v4 Flash, and **Sarvam's latest TTS model** (preview access; its name is withheld at Sarvam's request).

| Voice | TTS latency per line | Lines transcribed word for word | Audio total | A false commitments | C false commitments | C recall |
|---|---|---|---|---|---|---|
| Bulbul v4 Flash | 571 ms | 66/88 | 389 s | 19/40 | 4/40 | 0.60 |
| Latest TTS model | 822 ms | 61/88 | 452 s | 21/40 | 4/40 | 0.60 |

**Findings:**
- Chaser's false-commitment rate on audio is the same as on text: 4/40 with both voices.
- Recall *rose* on audio, from 0.45 to 0.60, because Saaras writes "five thousand" as "5000".
- The voices change what the system hears. Each line below changed in the round trip with one voice only. We can't tell whether the TTS or the STT caused each change:

| Said | Heard (latest TTS model) | Heard (Flash) | Why it matters |
|---|---|---|---|
| "We will refund 2100 within 2 days." | "We will refund 2000 100 within 2 days." | correct | **amount corrupted** |
| "…within 2 days, I confirm." | "…within two days." | correct | the commitment cue was dropped |
| "Ticket QX4444." | correct | "Ticket QX44444" | **reference corrupted** |
| "Timeline I cannot commit…" | "Climate, I cannot commit…" | correct | meaning lost |
| "TAT compensation" | "TET compensation" | correct | term lost |

Logs: `bench/audio-preview-log.json`, `bench/audio-flash-log.json`. Results: `bench/results-audio-*.json`.

**This is not a phone-call test.** It used clean synthetic speech, one speaker per line, and had no noise, interruptions or phone-line audio.

## What this does and doesn't show

- **Shown, on 40 blind written cases (v3):** Chaser records false money commitments far less often than plain Sarvam 105B: 2–3 of 40 against 12–13 of 40, and the paired test gives p ≈ 0.001 per run. Its F1 is also higher, so this isn't only caution. It costs recall: Chaser misses about 1 in 5 committed amounts, and loses the amount or the date on 6 of 20 firm cases.
- **Not shown:**
  - Behaviour on real bank calls. Every transcript is written by an AI.
  - Label accuracy. One annotator, with no agreement check.
  - That the follow-up question recovers missed promises.
  - Any advantage over competitor products. None were tested.

## Cost per case, from Sarvam's published prices (pay as you go, ex-GST, read 28 Dec 2026)

Sources: sarvam.ai/api-pricing and the Voice Agents pricing page.

| Step | Unit price | Assumed use per case | ₹ |
|---|---|---|---|
| Voice intake, Saaras | ₹0.49/min | 1 min | 0.49 |
| Bill or SMS read, Document AI extract | ₹1.00/page | 1 page | 1.00 |
| Sarvam 105B (case, promise, letter) | ₹10 in / ₹25 out per 1M tokens | ~6 calls × 3k in / 0.5k out | 0.26 |
| Outbound agent call | ₹3.50/min + telephony ₹0.40/min | 2 calls × 5 min | 39.00 |
| Spoken updates, Bulbul v4 Flash | ₹2.00/1k chars | 1,500 chars | 3.00 |
| Translation | ₹2.00/1k chars | 1,000 chars | 2.00 |
| **Variable cost per case** | | | **≈ ₹46** |

- **The calls are 85% of the cost.** Each extra follow-up call adds about ₹19.50. This is why Chaser's follow-up asks only about the debts still open instead of retelling the whole case.
- **Break-even.** At ₹79 per case, calls can use up to about 18 minutes in total before the case loses money, not counting acquisition costs or failed calls.
- **Not measured:** call minutes are assumed, not measured, because no real Chaser call has finished yet. Nobody has been offered a price. Consumer demand is **unmeasured**.

## Regression fixes after v3 (not blind)

An audit after v3 found three new ways the v2 fixes could record a false promise. All three are fixed, with unit tests (72 tests pass):
- "I can confirm 5000 was debited" was read as a promise.
- "Twenty five thousand" was read as 5000.
- "Eight hundred" was not read at all.

"Calendar days" and the Hindi spelling "जाएँगे" are now read. v3 has not been rerun since these changes, so the v3 table describes the earlier code.

The demo call script was run offline through the real 105B and the checks. It is the six lines below: "already resolved", "we will try ₹5,000 in three days", "₹4,500 approved", "the full ₹5,000 within three calendar days", "compensation not applicable", "reference CMP-4471". Result:
- reference CMP4471;
- firm promise of ₹5,000 in 3 calendar days, quoting the firm line, not the "try" line;
- compensation refused, and still owed.

## Known limits, worst first

1. **No end-to-end call yet.** The live flow is verified only up to the permission card. A recorded test call is pending: webhook → promise → partial payment → follow-up → closing.
2. **All transcripts are AI-written,** and the labels come from a single annotator.
3. **Recall is about 0.79.** Missed promises are caught later only if the follow-up question works, and that is not measured.
4. **The checks are pattern rules,** not language understanding. They fail on new phrasings (see the v3 failures).
5. **The audio test is synthetic,** with no noise, interruptions or phone line.
6. **The audio rebuild returns Hindi and Telugu in their own scripts.** There are few Telugu-script cues, so Telugu calls will mostly abstain.
7. **No consumer validation, pricing test or recovered money.** We claim none.
8. **The RBI reading is ours.** Compensation is claimed only for ATM failures (RBI/DPSS/2026-27/484, para 4.4 and row 1a), with no legal review.
9. **No competitor products were tested.** We claim no superiority over them.

## Dec 29: Simulation Lab and recall fixes

- **Simulation Lab:** 50 synthetic audio conversations (5 fictional companies; Bulbul speaks both sides, Saaras hears the company). Scenarios were written blind and frozen (sha256 `d9f1e0254a6578d0…`) before any run.
  - **First run, the only blind one:** plain 105B made 7 false money promises; Chaser made 1 false and missed 2. F1 0.87 vs 0.91.
- **Three fixes the lab exposed** (each with a test):
  - a read-back ticket number taken as the amount;
  - "I can only say ₹X" treated as a hedge;
  - "two ninety nine … to card only" not read as ₹299.
- **After the fixes:** on the lab, Chaser had 0 false and 0 missed, and plain 105B 9 false (it varies by run). The lab is now spent for Chaser.
- **v7 re-run with the fixed code (v7 is already spent):** Chaser 1/40 false (was 3), precision 0.94, recall 0.85, F1 0.90.
- **Still not shown by any fresh blind set:** that recall has improved.
- **AI persona walkthroughs:** in `docs/AI_PERSONA_TEST.md`. These were AI agents, not real users.
