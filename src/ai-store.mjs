// Local AI reviewer wiring: stored findings from llama.cpp.
import { aiStatus, reviewText, aiConfig } from './ai.mjs';
import { CATEGORIES } from './rules.mjs';

export { aiStatus, aiConfig };

// Adds AI findings to a document. A category that the rule engine already
// flagged is counted as agreement, not as a new finding.
export function mergeAiFindings(db, docId, list) {
  const existing = db.prepare('SELECT rule_id, category FROM findings WHERE doc_id = ?').all(docId);
  const flagged = new Set(existing.map((f) => f.category));
  const insert = db.prepare(`INSERT INTO findings
    (doc_id, rule_id, severity, category, regulator, title_en, title_ar, description_en, description_ar,
     recommendation_en, recommendation_ar, evidence, match_text, mentions, confidence, status,
     source, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open','ai',?,?)`);
  const ts = new Date().toISOString();
  let added = 0;
  let agreed = 0;
  for (const f of list) {
    if (flagged.has(f.category)) { agreed += 1; continue; }
    insert.run(
      docId,
      `AI-${f.category.toUpperCase().slice(0, 4)}`,
      f.severity,
      f.category,
      'AI review (local model)',
      f.title_en,
      f.title_ar,
      f.description_ar ? `${f.description_ar}` : 'مراجعة آلية بالذكاء الاصطناعي.',
      '',
      f.recommendation_ar,
      '',
      f.evidence,
      f.match,
      1,
      0.62,
      ts,
      ts,
    );
    flagged.add(f.category);
    added += 1;
  }
  db.prepare('UPDATE documents SET ai_reviewed_at = ? WHERE id = ?').run(ts, docId);
  return { added, agreed, skipped: list.length - added - agreed, categoryNames: Object.keys(CATEGORIES) };
}

export async function runAiReview(db, doc) {
  const result = await reviewText(doc.text, { title: doc.title, sourceType: doc.source_type });
  const merged = mergeAiFindings(db, doc.id, result.findings);
  return { ...merged, stats: result.stats, kept: result.findings.length, findings: result.findings };
}

export function addAiColumns(db) {
  const cols = () => db.prepare('PRAGMA table_info(findings)').all().map((c) => c.name);
  try {
    if (!cols().includes('source')) db.exec("ALTER TABLE findings ADD COLUMN source TEXT DEFAULT 'rule'");
  } catch (err) { void err; }
  try {
    const docCols = db.prepare('PRAGMA table_info(documents)').all().map((c) => c.name);
    if (!docCols.includes('ai_reviewed_at')) db.exec('ALTER TABLE documents ADD COLUMN ai_reviewed_at TEXT');
  } catch (err) { void err; }
}
