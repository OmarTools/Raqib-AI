# Evaluation — how good is Raqib?

This page records the measured numbers. Run the checks with `npm run eval` (rules)
or `npm run eval:ai` (rules + local model).

## Test data

`eval/golden.mjs` holds 15 labelled documents and `eval/holdout.mjs` holds 6 more.
Each case lists the risks a human reviewer must find, and 5 cases are clean
documents with an empty list. Text is Arabic and English, like real Saudi files.

| Set | Cases | Labelled risks | Clean cases |
|---|---|---|---|
| Tuning set | 15 | 32 | 4 |
| Held-out set | 6 | 10 | 1 |

The tuning set was used to fix rules. The held-out set was written after the
fixes and never used for tuning, so its score is the honest one.

## Metrics

Each finding is compared at rule level and at category level.

- **TP**: a labelled risk that the engine found.
- **FP**: a flag that the human label does not list (a false alarm).
- **FN**: a labelled risk that the engine missed.
- **Precision** = TP / (TP + FP). **Recall** = TP / (TP + FN).
- **F1** = harmonic mean of the two.
- **Hallucination rate** for the AI = quotes that do not exist in the document,
  divided by all quotes the model returned.

## Results — rule engine

| Version | Precision | Recall | F1 | TP | FP | FN |
|---|---|---|---|---|---|---|
| Before rule fixes (initial 12 cases) | 100.0% | 76.9% | 87.0% | 20 | 0 | 6 |
| After rule fixes (initial 12 cases) | 100.0% | 100.0% | 100.0% | 26 | 0 | 0 |
| After the 10 new rules (15 cases) | 100.0% | 100.0% | 100.0% | 32 | 0 | 0 |
| Held-out (6 cases, honest) | 100.0% | 100.0% | 100.0% | 10 | 0 | 0 |

False flags on the 5 clean documents: **0**.

The 6 misses in the first run were real defects:

| Rule | Problem | Fix |
|---|---|---|
| CTR-03 | "يتجدد العقد تلقائياً" did not match | allow words between the two words |
| CTR-05 | any mention of personal data counted as compliance | require real processor duties (breach notice, audit, deletion) |
| LBR-03 | "العمل الإضافي بدون مقابل" missed the article ال | optional article in the pattern |
| REC-03 | "الموافقة على الإجازات شفهية" missed | allow words between "موافقة" and "شفهي" |
| ECC-03 | the report delay sat in the next sentence | window across sentences |
| PDPL-01 | "national ID of some clients" had no digits | add a pattern for the phrase itself |

## Results — local AI reviewer

Model: **Qwen3-4B-Instruct-2507**, Q4_K_M, 2.5 GB, on this PC (i7-1165G7, 16 GB
RAM, CPU only). 16 documents, 16 chunks, temperature 0. These numbers come from
the 16-document set that was used before the rule catalogue grew to 34 rules.

| Measure | Value |
|---|---|
| Precision (category) | 62.5% |
| Recall (category) | 55.6% |
| F1 | 58.8% |
| TP / FP / FN | 10 / 6 / 8 |
| Valid JSON replies | 16 / 16 |
| Quotes checked | 17 |
| Quotes that were not in the text (dropped) | 0 |
| Hallucination rate after grounding | 0.0% |
| Total time | 427.8 s |
| Speed | 19.5 tokens/s |

Rules and AI together: precision 75.0%, recall 100.0%, F1 85.7%.

## What the numbers mean

1. The rule engine is faster and more exact than the 4B model on this set:
   100% F1, no false flags, milliseconds per document.
2. The model adds **no recall** (rules already reach 100%) and costs
   **25 points of precision**. It also needs about 27 s per document on this CPU.
3. So the model is an **advisory second reviewer**, not a gate. AI findings
   carry a badge, low confidence (0.62) and status `open`; a person must accept
   or close them.
4. Grounding works: 0 of 17 model quotes were invented. The quote check
   (`src/ai.mjs`) removes any finding whose words are not in the document.

## Limits

- The held-out set is small (6 cases, 10 risks). Treat 100% as "no known gap",
  not as a guarantee.
- Rules are regex based. They read what the words say, not what the contract
  means. A lawyer still reviews contracts.
- One language model run is one sample. A second run gave 63.2% / 66.7% / 64.9%,
  so expect about ±5 points between runs.
