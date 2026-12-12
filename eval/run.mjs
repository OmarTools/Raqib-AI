// Evaluation harness. Measures the rule engine (and the local AI reviewer)
// against the labelled set in eval/golden.mjs.
//
//   node eval/run.mjs            rules only
//   node eval/run.mjs --ai       rules + local model (needs llama-server)
//
// Metrics are counted at rule level (exact rule id) and at category level
// (privacy, contracts, ...). A flag that is not in the label list is a false
// positive; a label with no flag is a false negative.

import fs from 'node:fs';
import crypto from 'node:crypto';
import { analyze } from '../src/analyzer.mjs';
import { RULES } from '../src/rules.mjs';
import { GOLDEN, RULE_CATEGORY } from './golden.mjs';
import { HOLDOUT } from './holdout.mjs';
import { aiStatus, reviewText, aiConfig } from '../src/ai.mjs';

const useAi = process.argv.includes('--ai');
const fresh = process.argv.includes('--fresh');
const CACHE_FILE = new URL('./.ai-cache.json', import.meta.url);
let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch { cache = {}; }
const catOf = (id) => RULE_CATEGORY[id] || (RULES.find((r) => r.id === id)?.category ?? 'other');

function ratio(a, b) { return b === 0 ? 1 : a / b; }
function f1(p, r) { return p + r === 0 ? 0 : (2 * p * r) / (p + r); }

function scoreRows(rows, key) {
  let tp = 0, fp = 0, fn = 0;
  const perRule = new Map();
  for (const row of rows) {
    const exp = new Set(row.expect.map(key));
    const got = new Set(row.predicted.map(key));
    for (const e of exp) {
      const s = perRule.get(e) || { tp: 0, fn: 0, fp: 0 };
      if (got.has(e)) { tp += 1; s.tp += 1; } else { fn += 1; s.fn += 1; }
      perRule.set(e, s);
    }
    for (const g of got) {
      if (!exp.has(g)) { fp += 1; const s = perRule.get(g) || { tp: 0, fn: 0, fp: 0 }; s.fp += 1; perRule.set(g, s); }
    }
  }
  const p = ratio(tp, tp + fp);
  const r = ratio(tp, tp + fn);
  return { tp, fp, fn, precision: p, recall: r, f1: f1(p, r), perRule };
}

function pct(n) { return `${(n * 100).toFixed(1)}%`; }

async function main() {
  const rows = [];
  const aiTotals = { modelFindings: 0, droppedUngrounded: 0, droppedInvalid: 0, invalidJson: 0, ms: 0, promptTokens: 0, completionTokens: 0, chunks: 0 };
  let aiUp = false;

  if (useAi) {
    const st = await aiStatus();
    aiUp = st.up;
    if (!aiUp) {
      console.log(`\n  ! Local model is not running at ${st.url} (${st.error || 'no health'}).`);
      console.log('    Start llama-server, then run this again with --ai.\n');
    }
  }

  const CASES = [
    ...GOLDEN.map((c) => ({ ...c, set: 'tuned' })),
    ...HOLDOUT.map((c) => ({ ...c, set: 'holdout' })),
  ];

  for (const c of CASES) {
    const res = analyze(c.text, { sourceType: c.source_type });
    const ruleIds = res.findings.map((f) => f.rule_id);
    const start = Date.now();
    let aiFindings = [];
    if (useAi && aiUp) {
      const key = crypto.createHash('sha1').update(c.id + c.text).digest('hex');
      if (!fresh && cache[key]) {
        aiFindings = cache[key].findings;
        for (const k of Object.keys(aiTotals)) aiTotals[k] += cache[key].stats[k] || 0;
      } else {
        const out = await reviewText(c.text, { title: c.title, sourceType: c.source_type });
        aiFindings = out.findings;
        cache[key] = { id: c.id, findings: out.findings, stats: out.stats };
        for (const k of Object.keys(aiTotals)) aiTotals[k] += out.stats[k] || 0;
      }
    }
    rows.push({
      id: c.id,
      set: c.set,
      expect: c.expect,
      predicted: ruleIds,
      ai: aiFindings,
      ms: Date.now() - start,
      ruleMs: 0,
    });
  }

  const ruleLevel = scoreRows(rows, (x) => x);
  const catRows = rows.map((r) => ({ expect: r.expect.map(catOf), predicted: r.predicted.map(catOf) }));
  const ruleCat = scoreRows(catRows, (x) => x);
  const tuned = rows.filter((r) => r.set === 'tuned');
  const hold = rows.filter((r) => r.set === 'holdout');
  const tunedScore = scoreRows(tuned, (x) => x);
  const holdScore = scoreRows(hold, (x) => x);

  console.log('\n=== Raqib evaluation ===');
  console.log(`Tuning set: ${tuned.length} cases / ${tuned.reduce((n, r) => n + r.expect.length, 0)} risks`);
  console.log(`Held-out set: ${hold.length} cases / ${hold.reduce((n, r) => n + r.expect.length, 0)} risks`);
  console.log('\nRule engine, held-out set (honest number)');
  console.log(`  precision ${pct(holdScore.precision)}  recall ${pct(holdScore.recall)}  F1 ${pct(holdScore.f1)}`);
  console.log(`  TP ${holdScore.tp}  FP ${holdScore.fp}  FN ${holdScore.fn}`);
  console.log('\nRule engine, tuning set (rules were fixed on this set)');
  console.log(`  precision ${pct(tunedScore.precision)}  recall ${pct(tunedScore.recall)}  F1 ${pct(tunedScore.f1)}`);
  console.log('\nRule engine, all cases (rule id level)');
  console.log(`  precision ${pct(ruleLevel.precision)}  recall ${pct(ruleLevel.recall)}  F1 ${pct(ruleLevel.f1)}`);
  console.log(`  TP ${ruleLevel.tp}  FP ${ruleLevel.fp}  FN ${ruleLevel.fn}`);
  console.log('\nRule engine (category level — what the auditor sees)');
  console.log(`  precision ${pct(ruleCat.precision)}  recall ${pct(ruleCat.recall)}  F1 ${pct(ruleCat.f1)}`);

  console.log('\nPer case');
  for (const r of rows) {
    const miss = r.expect.filter((e) => !r.predicted.includes(e));
    const extra = r.predicted.filter((p) => !r.expect.includes(p));
    const mark = miss.length === 0 && extra.length === 0 ? 'ok  ' : 'diff';
    console.log(`  ${mark} ${r.id.padEnd(22)} found ${r.predicted.length} / expected ${r.expect.length}` +
      (miss.length ? `  miss: ${miss.join(',')}` : '') +
      (extra.length ? `  extra: ${extra.join(',')}` : ''));
  }

  const weak = [...ruleLevel.perRule.entries()]
    .filter(([, s]) => s.fn > 0 || s.fp > 0)
    .map(([id, s]) => ({ id, ...s, rec: ratio(s.tp, s.tp + s.fn) }))
    .sort((a, b) => a.rec - b.rec);
  if (weak.length) {
    console.log('\nPer rule gaps (recall < 100% or false positive)');
    for (const w of weak) console.log(`  ${w.id.padEnd(10)} recall ${pct(w.rec)}  tp ${w.tp}  fn ${w.fn}  fp ${w.fp}`);
  }

  if (useAi) {
    console.log('\nLocal AI reviewer');
    if (!aiUp) {
      console.log('  not measured (server down)');
    } else {
      const cats = new Map();
      for (const r of rows) for (const f of r.ai) cats.set(r.id, [...(cats.get(r.id) || []), f.category]);
      const aiRows = rows.map((r) => ({ expect: r.expect.map(catOf), predicted: [...new Set(cats.get(r.id) || [])] }));
      const aiScore = scoreRows(aiRows, (x) => x);
      const grounded = aiTotals.modelFindings - aiTotals.droppedUngrounded - aiTotals.droppedInvalid;
      const tok = aiTotals.promptTokens + aiTotals.completionTokens;
      console.log(`  precision ${pct(aiScore.precision)}  recall ${pct(aiScore.recall)}  F1 ${pct(aiScore.f1)}  (category level)`);
      console.log(`  TP ${aiScore.tp}  FP ${aiScore.fp}  FN ${aiScore.fn}`);
      console.log(`  valid JSON replies ${rows.length - aiTotals.invalidJson}/${rows.length}`);
      console.log(`  quotes checked ${aiTotals.modelFindings}  ungrounded dropped ${aiTotals.droppedUngrounded}  kept ${grounded}`);
      console.log(`  hallucination rate ${pct(ratio(aiTotals.droppedUngrounded, Math.max(1, aiTotals.modelFindings)))}`);
      console.log(`  time ${(aiTotals.ms / 1000).toFixed(1)} s for ${aiTotals.chunks} chunks  |  ${(tok / (aiTotals.ms / 1000)).toFixed(1)} tok/s`);
      console.log(`  model ${aiConfig().model} at ${aiConfig().url}`);

      const unionRows = rows.map((r) => ({
        expect: r.expect.map(catOf),
        predicted: [...new Set([...r.predicted.map(catOf), ...r.ai.map((f) => f.category)])],
      }));
      const u = scoreRows(unionRows, (x) => x);
      console.log('\nRules + AI together (category level)');
      console.log(`  precision ${pct(u.precision)}  recall ${pct(u.recall)}  F1 ${pct(u.f1)}`);
      console.log(`  TP ${u.tp}  FP ${u.fp}  FN ${u.fn}`);
    }
  }

  const clean = rows.filter((r) => r.expect.length === 0);
  if (clean.length) {
    const fpOnClean = clean.reduce((n, r) => n + r.predicted.length, 0);
    console.log(`\nClean documents: ${clean.length}   false flags on clean documents: ${fpOnClean}`);
  }
  if (useAi) {
    try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 2)); } catch { /* cache is optional */ }
  }
  console.log('');
}

main().catch((err) => { console.error(err); process.exit(1); });
