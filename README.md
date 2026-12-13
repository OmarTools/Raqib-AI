<p align="center">
  <img src="assets/logo.png" alt="Raqib logo" width="120" height="120">
</p>

<h1 align="center">Raqib · رقيب</h1>

<p align="center">
  <b>Compliance and risk monitoring for Saudi companies.</b><br>
  It reads documents and messages, flags compliance risks with evidence, tracks remediation and writes the audit report.<br>
  Runs fully offline on one PC. Arabic and English.
</p>

<p align="center">
  <img alt="Node" src="https://img.shields.io/badge/Node.js-22.5%2B-0e3b2e">
  <img alt="Dependencies" src="https://img.shields.io/badge/npm%20dependencies-0-c9a227">
  <img alt="Languages" src="https://img.shields.io/badge/UI-Arabic%20%2B%20English-0e3b2e">
  <img alt="Rules" src="https://img.shields.io/badge/rules-34-c9a227">
  <img alt="License" src="https://img.shields.io/badge/license-MIT-0e3b2e">
</p>

---

## Why this exists

A Saudi company must follow PDPL (data protection), NCA ECC (cyber security), ZATCA (e-invoicing), the Labor Law and anti-bribery rules. Most small and mid-size companies have no compliance officer. They also cannot send private documents to an online AI service.

Raqib solves both problems. It runs on the company PC. It finds the risk, shows the exact sentence, cites the official regulation, and creates a task with an owner and a due date. At the end of the month it produces a printable audit report.

**Designed around the five jobs a compliance monitor must do:**

| Job | How Raqib does it |
|---|---|
| Monitor documents and communications | Add a policy, contract, email or invoice. Every new document is scanned at once. |
| Flag potential compliance risks | 34 bilingual rules across 10 areas, plus an optional local AI reviewer. |
| Explain the risk with evidence | Every flag keeps the sentence that caused it, with the matched words highlighted. |
| Track remediation | A task board with owner, due date and state. Closing a task closes the finding. |
| Generate audit reports | A4 print-ready bilingual report with the finding register, remediation plan and official sources. |

<p align="center">
  <img src="docs/screenshots/overview.png" alt="Risk overview" width="880">
</p>

---

## Quick start

### Option 1 — Windows executable (no Node.js needed)

Download `Raqib.exe` from [Releases](../../releases/latest), double-click it, and the app opens in your browser.
The database is saved in `%USERPROFILE%\.raqib\data`.

> Windows SmartScreen may show a warning because the file is not code-signed. Choose "More info" → "Run anyway".

### Option 2 — From source

```bash
git clone https://github.com/OmarTools/Raqib-AI.git
cd Raqib-AI
npm start          # http://127.0.0.1:4173
```

Node.js 22.5 or newer. There are **no npm dependencies** to install.

### Optional — local AI reviewer

```bash
npm run ai         # starts llama.cpp on 127.0.0.1:8080
```

See [Model options](#model-options) for the file to download. Without the model the app still works: the rule engine does not need it.

### Tests

```bash
npm test           # storage and workflow tests (node:test)
npm run eval       # rule engine against the labelled set
npm run eval:ai    # also measures the local model
```

### Day-to-day use

| Task | How |
|---|---|
| Add many files at once | In the add-document dialog, select several `.txt`, `.md` or `.csv` files. Up to 50 per import. |
| Correct a document | Open the document → **Edit & rescan**. The rules run again and old rule findings are replaced. |
| Remove a document | Open the document → **Delete**. Its findings and tasks are removed. |
| Add your own rule | **Rules** → enter an id, category, severity and one regular expression per line. New and edited documents are checked against it. |
| Change the company name, CR or VAT number | **Settings**. The values appear in the header and in reports. |
| Export a PDF | On a report row, press **PDF**. It uses Microsoft Edge on this PC, so no extra software is needed. |
| Watch a shared folder | `npm run watch -- --dir "D:/Compliance/Inbox"`. New text files are sent to the app every 5 seconds. |
| Require a login | Start with `RAQIB_PASSWORD=yourpassword npm start`. Without it the app is open on localhost only. |

---

## How it works

```mermaid
flowchart LR
    A[Document<br/>policy · contract<br/>email · invoice] --> B[Ingest<br/>title, type, party]
    B --> C{Rule engine<br/>34 bilingual rules}
    C --> D[Finding<br/>severity · regulator]
    D --> E[Evidence<br/>sentence + match]
    E --> F[Official source<br/>SDAIA · NCA · ZATCA]
    D --> G[Remediation task<br/>owner · due date]
    G --> H[Audit report<br/>A4 · bilingual]
    C -.optional.-> I[Local LLM<br/>second reviewer]
    I --> J{Quote check}
    J -->|quote in text| K[AI finding<br/>badge · low confidence]
    J -->|quote not in text| L[Dropped]
    K --> E
```

**Rule engine.** 34 rules in `src/rules.mjs`. Each rule has an id, a category, a severity, a regulator, bilingual text, a recommendation and regex patterns for Arabic and English. Some rules are "missing clause" checks: a contract with no confidentiality clause is a finding. Every match becomes a finding, and the evidence is the sentence around the match.

**Grounding.** The rule engine cannot invent evidence: the evidence is a slice of the document. The AI reviewer can, so every AI quote is normalised (diacritics, alef/ya/ta-marbuta variants) and searched in the text. A quote that is not there is dropped and counted. On the test set, 17 quotes were checked and 0 were invented.

**Human in the loop.** No finding closes by itself. AI findings start with confidence 0.62 and must be accepted, reviewed or closed by a person. Closing a task sets the finding to `remediated`.

```mermaid
sequenceDiagram
    participant U as Compliance officer
    participant R as Raqib
    participant M as Local model
    U->>R: Add document
    R->>R: Rules → findings + evidence
    U->>R: Run AI review
    R->>M: Text chunk (2,600 chars)
    M-->>R: JSON findings + quotes
    R->>R: Drop quotes not in the text
    R-->>U: New findings (AI badge) + agreements
    U->>R: Accept / create task / close
    R->>R: Report at month end
```

---

## Regulation coverage

Every finding links to the official document. The links are in the app and in the audit report.

| Area | Rules | Regulator and source |
|---|---|---|
| Data privacy | PDPL-01…04 | SDAIA — PDPL, its Implementing Regulations, cross-border transfer rules, privacy-policy guideline |
| Information security | ECC-01…03 | NCA — Essential Cybersecurity Controls (ECC-1:2018), cloud controls (CCC-1:2020) |
| AML and financial crime | AML-01…04 | SAMA AML/CFT rules, sanctions screening |
| Anti-bribery | BRB-01…02 | Nazaha — anti-bribery rules |
| Contracts | CTR-01…06 | Contract review, PDPL processor duties |
| Labor and HR | LBR-01…06 | MHRSD — Labor Law, wage protection, work permits, model contracts |
| Tax and e-invoicing | ZAT-01…02 | ZATCA — e-invoicing regulation and implementation resolution |
| Records and confidentiality | REC-01…03 | PDPL standards, NCA ECC |
| Competition | CMP-01…02 | GAC — Competition Law and merger control |
| Corporate and investment | COR-01…02 | MCI — anti-commercial concealment; MISA — Investment Law |

26 official sources are catalogued in `src/references.mjs` (checked on the regulator sites in December 2026). They include the Bureau of Experts laws portal, the Umm Al-Qura Official Gazette, the Ministry of Justice portal and Najiz, as well as the sector regulators.

---

## Evaluation

I labelled 21 documents (Arabic and English, 42 risks, 5 clean control documents) and measured the engine. Full method and error analysis: **[docs/EVALUATION.md](docs/EVALUATION.md)**.

**Rule engine**

| Version | Precision | Recall | F1 |
|---|---|---|---|
| First run, before fixes | 100.0% | 76.9% | 87.0% |
| After 6 rule fixes (tuning set) | 100.0% | 100.0% | 100.0% |
| Held-out set, never used for tuning | 100.0% | 100.0% | 100.0% |

False flags on the 5 clean documents: **0**.

**Local AI reviewer** (Qwen3-4B-Instruct-2507, Q4_K_M, CPU only, i7-1165G7, 16 GB RAM). These AI numbers were measured on the earlier 16-document set, before the 10 new rules were added.

| Measure | Value |
|---|---|
| Precision / Recall / F1 (category level) | 62.5% / 55.6% / 58.8% |
| Valid JSON replies | 16 / 16 |
| Quotes invented | 0 of 17 (0.0%) |
| Speed | 19.5 tokens/s · ~27 s per document |
| Rules + AI together | precision 75.0%, recall 100.0%, F1 85.7% |

**Finding.** On this task the rule engine beats the 4B model: it is exact, instant and free. The model adds no recall and costs 25 points of precision. So the model ships as an **advisory second reviewer**, not as a gate. This is a deliberate design decision, backed by measurement.

**Honest limits.** The held-out set is small (6 documents, 10 risks): read 100% as "no known gap", not a guarantee. Rules are regex-based, so they read words, not meaning — a lawyer still reviews contracts. Model scores move about ±5 points between runs.

---

## Model options

Sizes are the actual GGUF file sizes I checked on Hugging Face. All models below run on CPU; a GPU makes them faster.

| Device | Model | File size | RAM needed | Notes |
|---|---|---|---|---|
| Very weak laptop (4 GB) | Qwen3-0.6B (Q8_0) | 0.64 GB | ~4 GB | Fast, weak reasoning. Use rules only. |
| Weak laptop (8 GB) | Qwen3-1.7B (Q8_0) | 1.8 GB | ~6 GB | Small but usable for short emails. |
| **This project's default (8–16 GB)** | **Qwen3-4B-Instruct-2507 (Q4_K_M)** | **2.5 GB** | **~8 GB** | **Measured here: 19.5 tok/s.** Best quality per GB. |
| Medium (16 GB) | Qwen3-8B (Q4_K_M) | 5.0 GB | ~12 GB | Better judgement on long contracts. |
| Strong (24–32 GB, or 12 GB GPU) | Qwen3-14B (Q4_K_M) | 9.0 GB | ~20 GB | Strong Arabic, slower on CPU. |
| Workstation (32 GB+, or 16 GB GPU) | Mistral Small 3.1 24B (Q4_K_M) | 14.3 GB | ~28 GB | Apache 2.0, strong multilingual. |
| GPU 16 GB+ | gpt-oss-20b (Q4_K_M) | 11.5 GB | ~24 GB | Strong reasoning, needs a GPU to be fast. |

**Arabic specialists to watch:** ALLaM-7B (SDAIA, Apache 2.0), Falcon-H1-Arabic-3B and Jais. Their Arabic quality is better than generic models, but published GGUF weights and licences change — check the model card before you plan a deployment. I did not benchmark them here.

**How to switch model:** put the GGUF file in `%LOCALAPPDATA%\raqib-ai\models`, then:

```bash
RAQIB_AI_FILE=Qwen3-8B-Q4_K_M.gguf npm run ai
```

---

## Repository layout

```
src/
  rules.mjs        34-rule catalogue, bilingual, scoring
  analyzer.mjs     rule runner + evidence extraction
  ai.mjs           local model client, chunking, quote grounding
  ai-store.mjs     merge AI findings into the database
  db.mjs           SQLite schema, queries, demo seed
  server.mjs       HTTP API + static files (no framework)
  report.mjs       A4 print-ready bilingual report
  references.mjs   26 official Saudi sources
public/            UI (vanilla JS, RTL + LTR), login page
test/              storage and workflow tests (node:test)
eval/              labelled set, holdout set, metrics runner
scripts/           model launcher, folder watcher, build entry, smoke test
.github/workflows/ CI: tests, evaluation, server start
docs/              evaluation, screenshots
```

---

## Data and privacy

- Everything runs on `127.0.0.1`. No outbound calls, no telemetry, no accounts.
- Set `RAQIB_PASSWORD` to require a login. Sessions use a signed cookie; there is no account list.
- The database is a single SQLite file (`data/raqib.db`, or `%USERPROFILE%\.raqib\data` for the executable).
- The model file stays on the PC. Document text never leaves it.
- `data/` and models are git-ignored.

---

## Roadmap

- [x] Batch import and folder watch.
- [x] Rule editor in the UI (no code change to add a rule).
- [x] Edit and delete documents, with a rescan.
- [x] Company profile in settings.
- [x] Password login and PDF export.
- [x] Storage tests and a CI workflow.
- [ ] Arabic model benchmark (ALLaM, Jais) against the same labelled set.
- [ ] Signed Windows build (the build script has the signing step; a certificate is needed).

---

## What this project shows

- **Domain work in a regulated market:** PDPL, NCA ECC, ZATCA, Labor Law, Nazaha — with official sources, not guesses.
- **AI engineering with measurement:** labelled set, held-out set, precision/recall/F1, hallucination rate after grounding, latency, and a decision to *not* ship the model as a gate.
- **Full-stack without a framework:** `node:http` API, `node:sqlite`, vanilla RTL UI, print CSS, single-file Windows build.
- **Product thinking:** evidence first, human in the loop, remediation tracking, audit trail.

## License

MIT — see [LICENSE](LICENSE).

<p align="center"><a href="README.ar.md">اقرأ بالعربية</a></p>
