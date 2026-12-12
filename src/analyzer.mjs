// Deterministic compliance analyzer.
// Runs the rule catalog against a document and returns findings with the exact
// sentence that triggered each rule (the evidence).

import { RULES, scoreFindings } from './rules.mjs';

const MAX_EVIDENCE = 320;

function clean(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function sentenceAround(text, index, matchLength) {
  const back = ['\n', '.', '؟', '!', '?', '؛'];
  let start = 0;
  for (const ch of back) {
    const i = text.lastIndexOf(ch, index - 1);
    if (i > start) start = i + 1;
  }
  let end = text.length;
  for (const ch of ['\n', '.', '؟', '!', '?', '؛']) {
    const i = text.indexOf(ch, index + matchLength);
    if (i !== -1 && i + 1 < end) end = i + 1;
  }
  // Keep the match in view: start a little before it when the sentence is long.
  let from = start;
  if (index - start > 150) from = index - 120;
  let to = end;
  if (to - from > MAX_EVIDENCE) to = from + MAX_EVIDENCE;
  let s = clean(text.slice(from, to));
  if (from > start) s = '…' + s;
  if (to < end) s = s + '…';
  return s;
}

function toGlobal(re) {
  const flags = re.flags.includes('g') ? re.flags : re.flags + 'g';
  return new RegExp(re.source, flags);
}

export function analyze(text, { sourceType = 'document', extraRules = [] } = {}) {
  const body = String(text || '');
  const findings = [];
  const byRule = new Map();

  for (const rule of [...RULES, ...extraRules]) {
    // `when` limits a rule to documents that contain the needed context.
    if (rule.when && !rule.when.test(body)) continue;
    // `absent` skips the rule when the document already handles the topic.
    if (rule.absent && rule.absent.some((p) => new RegExp(p.source, p.flags.replace('g', '')).test(body))) continue;

    if (rule.clause) {
      if (sourceType !== 'contract') continue;
      const hasClause = rule.clause.phrases.some((p) => {
        const re = new RegExp(p.source, p.flags.replace('g', ''));
        return re.test(body);
      });
      if (!hasClause) {
        findings.push(buildFinding(rule, {
          evidence: `No "${rule.clause.label.en}" found. The full document was checked.`,
          match: rule.clause.label.en,
          mentions: 1,
        }));
      }
      continue;
    }

    let mentions = 0;
    let best = null;
    for (const pattern of rule.patterns || []) {
      const re = toGlobal(pattern);
      let m;
      let guard = 0;
      while ((m = re.exec(body)) !== null && guard < 200) {
        guard += 1;
        if (m[0].length === 0) { re.lastIndex += 1; continue; }
        mentions += 1;
        const evidence = sentenceAround(body, m.index, m[0].length);
        const score = (m[0].length || 0) + (evidence.length > 60 ? 5 : 0);
        if (!best || score > best.score) {
          best = { evidence, match: clean(m[0]), score };
        }
      }
    }
    if (best) {
      byRule.set(rule.id, buildFinding(rule, { evidence: best.evidence, match: best.match, mentions }));
    }
  }

  for (const f of byRule.values()) findings.push(f);
  findings.sort((a, b) => weight(b.severity) - weight(a.severity));
  return { findings, riskScore: scoreFindings(findings) };
}

function weight(s) {
  return { critical: 4, high: 3, medium: 2, low: 1 }[s] || 0;
}

function buildFinding(rule, { evidence, match, mentions }) {
  return {
    rule_id: rule.id,
    category: rule.category,
    regulator: rule.regulator,
    severity: rule.severity,
    title_en: rule.title.en,
    title_ar: rule.title.ar,
    description_en: rule.description.en,
    description_ar: rule.description.ar,
    recommendation_en: rule.recommendation.en,
    recommendation_ar: rule.recommendation.ar,
    evidence,
    match,
    mentions,
    confidence: rule.clause ? 0.95 : Math.min(0.98, 0.7 + 0.03 * mentions),
  };
}
