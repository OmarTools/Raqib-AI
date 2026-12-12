// SQLite storage (node:sqlite, built into Node 22.5+). No external packages.
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { analyze } from './analyzer.mjs';
import { CATEGORIES } from './rules.mjs';
import { scoreFindings } from './rules.mjs';
import { addAiColumns } from './ai-store.mjs';

// Standalone builds keep the database in the user profile.
const dataDir = process.env.RAQIB_DATA || path.join(process.cwd(), 'data');
fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, 'raqib.db'));
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL,
  counterparty TEXT,
  owner TEXT,
  language TEXT DEFAULT 'mixed',
  text TEXT NOT NULL,
  risk_score INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS findings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  doc_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  rule_id TEXT NOT NULL,
  severity TEXT NOT NULL,
  category TEXT NOT NULL,
  regulator TEXT,
  title_en TEXT, title_ar TEXT,
  description_en TEXT, description_ar TEXT,
  recommendation_en TEXT, recommendation_ar TEXT,
  evidence TEXT, match_text TEXT,
  mentions INTEGER DEFAULT 1,
  confidence REAL DEFAULT 0.8,
  status TEXT DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  finding_id INTEGER NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
  owner TEXT NOT NULL,
  due_date TEXT,
  status TEXT DEFAULT 'pending',
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  period_from TEXT,
  period_to TEXT,
  payload TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS activity (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS custom_rules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL,
  severity TEXT NOT NULL,
  regulator TEXT,
  title_en TEXT, title_ar TEXT,
  description_en TEXT, description_ar TEXT,
  recommendation_en TEXT, recommendation_ar TEXT,
  patterns TEXT NOT NULL,
  created_at TEXT NOT NULL
);
`);

addAiColumns(db);

export const now = () => new Date().toISOString();

export function logActivity(kind, message) {
  db.prepare('INSERT INTO activity (ts, kind, message) VALUES (?, ?, ?)').run(now(), kind, message);
}

// ---------------------------------------------------------------- settings
const DEFAULT_SETTINGS = {
  company_name_en: 'Nujoom Industrial Group',
  company_name_ar: 'مجموعة نجوم الصناعية',
  sector_en: 'Manufacturing & services',
  sector_ar: 'التصنيع والخدمات',
  cr: '1010XXXXXX',
  vat: '300XXXXXXXXXXX',
};

export function getSettings() {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    if (row.key in out) out[row.key] = row.value ?? '';
  }
  return out;
}

export function saveSettings(patch = {}) {
  const stmt = db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  for (const [k, v] of Object.entries(patch)) {
    if (k in DEFAULT_SETTINGS) stmt.run(k, String(v ?? ''));
  }
  logActivity('settings', 'Company profile updated');
  return getSettings();
}

// ---------------------------------------------------------------- custom rules
export function loadCustomRules() {
  return db.prepare('SELECT * FROM custom_rules ORDER BY id').all().map((row) => {
    let patterns = [];
    try { patterns = JSON.parse(row.patterns || '[]'); } catch { patterns = []; }
    return {
      id: row.rule_id,
      category: row.category,
      severity: row.severity,
      regulator: row.regulator || 'Custom rule',
      custom: true,
      title: { en: row.title_en, ar: row.title_ar },
      description: { en: row.description_en, ar: row.description_ar },
      recommendation: { en: row.recommendation_en, ar: row.recommendation_ar },
      patterns: patterns
        .map((p) => { try { return new RegExp(p, 'gi'); } catch { return null; } })
        .filter(Boolean),
    };
  }).filter((r) => r.patterns.length > 0);
}

export function listCustomRules() {
  return db.prepare('SELECT * FROM custom_rules ORDER BY id').all().map((r) => ({ ...r, patterns: JSON.parse(r.patterns || '[]') }));
}

export function createCustomRule(input = {}) {
  const id = String(input.rule_id || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{3,24}$/.test(id)) throw new Error('Rule id must be 3-24 letters, digits or dashes');
  if (!CATEGORY_KEYS.includes(input.category)) throw new Error('Unknown category');
  if (!['critical', 'high', 'medium', 'low'].includes(input.severity)) throw new Error('Unknown severity');
  const patterns = (Array.isArray(input.patterns) ? input.patterns : [])
    .map((p) => String(p || '').trim()).filter(Boolean);
  if (!patterns.length) throw new Error('At least one pattern is required');
  for (const p of patterns) {
    try { new RegExp(p); } catch { throw new Error(`Invalid pattern: ${p}`); }
  }
  if (!String(input.title_ar || input.title_en || '').trim()) throw new Error('A title is required');
  db.prepare(`INSERT INTO custom_rules
    (rule_id, category, severity, regulator, title_en, title_ar, description_en, description_ar,
     recommendation_en, recommendation_ar, patterns, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    id, input.category, input.severity, input.regulator || 'Custom rule',
    input.title_en || '', input.title_ar || '', input.description_en || '', input.description_ar || '',
    input.recommendation_en || '', input.recommendation_ar || '', JSON.stringify(patterns), now(),
  );
  logActivity('rules', `Custom rule ${id} added`);
  return listCustomRules().find((r) => r.rule_id === id);
}

export function deleteCustomRule(id) {
  db.prepare('DELETE FROM custom_rules WHERE rule_id = ?').run(id);
  logActivity('rules', `Custom rule ${id} removed`);
  return true;
}

const CATEGORY_KEYS = Object.keys(CATEGORIES);

// ---------------------------------------------------------------- documents
export function addDocument({ title, source_type = 'document', counterparty = '', owner = '', text, created_at }) {
  const result = analyze(text, { sourceType: source_type, extraRules: loadCustomRules() });
  const ts = created_at || now();
  const info = db
    .prepare('INSERT INTO documents (title, source_type, counterparty, owner, text, risk_score, created_at) VALUES (?,?,?,?,?,?,?)')
    .run(title, source_type, counterparty || '', owner || '', text, result.riskScore, ts);
  const docId = Number(info.lastInsertRowid);

  const insert = db.prepare(`INSERT INTO findings
    (doc_id, rule_id, severity, category, regulator, title_en, title_ar, description_en, description_ar,
     recommendation_en, recommendation_ar, evidence, match_text, mentions, confidence, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const f of result.findings) {
    insert.run(docId, f.rule_id, f.severity, f.category, f.regulator, f.title_en, f.title_ar,
      f.description_en, f.description_ar, f.recommendation_en, f.recommendation_ar,
      f.evidence, f.match, f.mentions, f.confidence, 'open', ts, ts);
  }
  logActivity('document', `Added "${title}" — ${result.findings.length} risk flag(s)`);
  return { id: docId, riskScore: result.riskScore, findingCount: result.findings.length };
}

export function listDocuments() {
  return db.prepare(`
    SELECT d.*, (SELECT COUNT(*) FROM findings f WHERE f.doc_id = d.id) AS finding_count,
           (SELECT COUNT(*) FROM findings f WHERE f.doc_id = d.id AND f.severity IN ('critical','high')) AS severe_count
    FROM documents d ORDER BY d.created_at DESC`).all();
}

export function addDocumentsBulk(items = []) {
  const out = [];
  for (const item of items.slice(0, 50)) {
    const title = String(item.title || '').trim();
    const text = String(item.text || '').trim();
    if (!title || text.length < 20) continue;
    out.push({ title, ...addDocument({
      title,
      text,
      source_type: item.source_type || 'document',
      counterparty: item.counterparty || '',
      owner: item.owner || '',
    }) });
  }
  logActivity('document', `Bulk import: ${out.length} document(s) added`);
  return out;
}

// Re-scans a document after an edit. AI findings are kept.
export function updateDocument(id, patch = {}) {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!doc) return null;
  const title = String(patch.title ?? doc.title).trim();
  const text = String(patch.text ?? doc.text);
  const source_type = patch.source_type ?? doc.source_type;
  const counterparty = patch.counterparty ?? doc.counterparty;
  const owner = patch.owner ?? doc.owner;
  if (!title) throw new Error('Title is required');
  if (text.trim().length < 20) throw new Error('Document text is too short (minimum 20 characters)');

  const result = analyze(text, { sourceType: source_type, extraRules: loadCustomRules() });
  const ts = now();
  db.prepare('UPDATE documents SET title = ?, text = ?, source_type = ?, counterparty = ?, owner = ?, risk_score = ? WHERE id = ?')
    .run(title, text, source_type, counterparty || '', owner || '', result.riskScore, id);
  db.prepare("DELETE FROM findings WHERE doc_id = ? AND source = 'rule'").run(id);

  const insert = db.prepare(`INSERT INTO findings
    (doc_id, rule_id, severity, category, regulator, title_en, title_ar, description_en, description_ar,
     recommendation_en, recommendation_ar, evidence, match_text, mentions, confidence, status, created_at, updated_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'open',?,?)`);
  for (const f of result.findings) {
    insert.run(id, f.rule_id, f.severity, f.category, f.regulator, f.title_en, f.title_ar,
      f.description_en, f.description_ar, f.recommendation_en, f.recommendation_ar,
      f.evidence, f.match, f.mentions, f.confidence, ts, ts);
  }
  logActivity('document', `Re-scanned "${title}" — ${result.findings.length} rule flag(s)`);
  return { id, riskScore: result.riskScore, findingCount: result.findings.length };
}

export function deleteDocument(id) {
  const doc = db.prepare('SELECT title FROM documents WHERE id = ?').get(id);
  if (!doc) return false;
  db.prepare('DELETE FROM documents WHERE id = ?').run(id);
  logActivity('document', `Deleted "${doc.title}" and its findings`);
  return true;
}

export function getDocument(id) {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(id);
  if (!doc) return null;
  doc.findings = db.prepare('SELECT * FROM findings WHERE doc_id = ? ORDER BY CASE severity WHEN \'critical\' THEN 0 WHEN \'high\' THEN 1 WHEN \'medium\' THEN 2 ELSE 3 END').all(id);
  return doc;
}

// ---------------------------------------------------------------- findings
const FINDING_JOIN = `SELECT f.*, d.title AS doc_title, d.source_type AS doc_type,
  t.id AS task_id, t.owner AS task_owner, t.due_date AS task_due, t.status AS task_status
  FROM findings f JOIN documents d ON d.id = f.doc_id
  LEFT JOIN tasks t ON t.id = (SELECT id FROM tasks WHERE finding_id = f.id ORDER BY id DESC LIMIT 1)`;

export function listFindings(filters = {}) {
  const where = [];
  const args = [];
  if (filters.status && filters.status !== 'all') { where.push('f.status = ?'); args.push(filters.status); }
  if (filters.severity && filters.severity !== 'all') { where.push('f.severity = ?'); args.push(filters.severity); }
  if (filters.category && filters.category !== 'all') { where.push('f.category = ?'); args.push(filters.category); }
  if (filters.doc_id) { where.push('f.doc_id = ?'); args.push(Number(filters.doc_id)); }
  if (filters.q) {
    where.push('(f.title_en LIKE ? OR f.title_ar LIKE ? OR d.title LIKE ? OR f.evidence LIKE ?)');
    const like = `%${filters.q}%`;
    args.push(like, like, like, like);
  }
  const sql = `${FINDING_JOIN} ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
    ORDER BY CASE f.severity WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, f.created_at DESC`;
  return db.prepare(sql).all(...args);
}

export function getFinding(id) {
  return db.prepare(`${FINDING_JOIN} WHERE f.id = ?`).get(id);
}

export function updateFindingStatus(id, status) {
  const allowed = ['open', 'in_review', 'remediated', 'accepted'];
  if (!allowed.includes(status)) throw new Error('Invalid status');
  db.prepare('UPDATE findings SET status = ?, updated_at = ? WHERE id = ?').run(status, now(), id);
  const f = getFinding(id);
  if (f) logActivity('finding', `Finding #${id} moved to ${status}`);
  return f;
}

// ---------------------------------------------------------------- tasks
export function createTask({ finding_id, owner, due_date, notes }) {
  const info = db.prepare('INSERT INTO tasks (finding_id, owner, due_date, status, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
    .run(finding_id, owner, due_date || null, 'pending', notes || '', now(), now());
  db.prepare('UPDATE findings SET status = ?, updated_at = ? WHERE id = ? AND status = ?').run('in_review', now(), finding_id, 'open');
  logActivity('task', `Remediation task created for finding #${finding_id} (owner: ${owner})`);
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(Number(info.lastInsertRowid));
}

export function listTasks() {
  return db.prepare(`SELECT t.*, f.title_en, f.title_ar, f.severity, f.status AS finding_status, d.title AS doc_title
    FROM tasks t JOIN findings f ON f.id = t.finding_id JOIN documents d ON d.id = f.doc_id
    ORDER BY (t.status = 'done') ASC, t.due_date ASC`).all();
}

export function updateTask(id, patch) {
  const current = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
  if (!current) return null;
  const status = patch.status ?? current.status;
  const notes = patch.notes ?? current.notes;
  const owner = patch.owner ?? current.owner;
  const due_date = patch.due_date ?? current.due_date;
  db.prepare('UPDATE tasks SET status = ?, notes = ?, owner = ?, due_date = ?, updated_at = ? WHERE id = ?')
    .run(status, notes, owner, due_date, now(), id);
  if (status === 'done') {
    db.prepare('UPDATE findings SET status = ?, updated_at = ? WHERE id = ?').run('remediated', now(), current.finding_id);
  }
  logActivity('task', `Task #${id} updated to ${status}`);
  return db.prepare('SELECT * FROM tasks WHERE id = ?').get(id);
}

// ---------------------------------------------------------------- overview
export function companyProfile() {
  const s = getSettings();
  return {
    name_en: s.company_name_en, name_ar: s.company_name_ar,
    sector_en: s.sector_en, sector_ar: s.sector_ar,
    cr: s.cr, vat: s.vat,
  };
}

export function overview() {
  const docs = listDocuments();
  const findings = listFindings({ status: 'all' });
  const open = findings.filter((f) => f.status === 'open' || f.status === 'in_review');
  const allTasks = listTasks();
  const today = new Date().toISOString().slice(0, 10);
  const overdue = allTasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < today);

  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  const byCategory = {};
  const byStatus = { open: 0, in_review: 0, remediated: 0, accepted: 0 };
  for (const f of findings) {
    bySeverity[f.severity] = (bySeverity[f.severity] || 0) + 1;
    byStatus[f.status] = (byStatus[f.status] || 0) + 1;
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
  }

  const riskScore = scoreFindings(open.map((f) => ({ ...f, rule_id: f.rule_id })));
  const remediated = byStatus.remediated + byStatus.accepted;
  const complianceRate = findings.length ? Math.round((remediated / findings.length) * 100) : 100;

  return {
    company: companyProfile(),
    riskScore,
    riskLevel: riskScore >= 70 ? 'critical' : riskScore >= 45 ? 'high' : riskScore >= 20 ? 'medium' : 'low',
    documents: docs.length,
    findings: findings.length,
    openFindings: open.length,
    bySeverity,
    byCategory,
    byStatus,
    complianceRate,
    tasks: { total: allTasks.length, open: allTasks.filter((t) => t.status !== 'done').length, overdue: overdue.length },
    overdue,
    topFindings: open.slice(0, 6),
    recentActivity: db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 12').all(),
  };
}

// ---------------------------------------------------------------- reports
export function buildReportPayload({ from, to }) {
  const findings = listFindings({ status: 'all' }).filter((f) => {
    const day = (f.created_at || '').slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  });
  const docs = listDocuments().filter((d) => {
    const day = (d.created_at || '').slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  });
  const tasks = listTasks().filter((t) => findings.some((f) => f.id === t.finding_id));
  const byCategory = {};
  const bySeverity = { critical: 0, high: 0, medium: 0, low: 0 };
  const byStatus = { open: 0, in_review: 0, remediated: 0, accepted: 0 };
  for (const f of findings) {
    byCategory[f.category] = (byCategory[f.category] || 0) + 1;
    bySeverity[f.severity] += 1;
    byStatus[f.status] += 1;
  }
  return {
    generatedAt: now(),
    period: { from: from || 'all', to: to || 'today' },
    documents: docs.map((d) => ({ id: d.id, title: d.title, source_type: d.source_type, counterparty: d.counterparty, risk_score: d.risk_score, created_at: d.created_at })),
    findings,
    tasks,
    byCategory,
    bySeverity,
    byStatus,
    riskScore: scoreFindings(findings.filter((f) => f.status === 'open' || f.status === 'in_review')),
    conclusion: '',
  };
}

export function saveReport({ title, from, to, conclusion }) {
  const payload = buildReportPayload({ from, to });
  payload.conclusion = conclusion || '';
  const info = db.prepare('INSERT INTO reports (title, period_from, period_to, payload, created_at) VALUES (?,?,?,?,?)')
    .run(title, from || null, to || null, JSON.stringify(payload), now());
  logActivity('report', `Audit report generated: ${title}`);
  return Number(info.lastInsertRowid);
}

export function listReports() {
  return db.prepare('SELECT id, title, period_from, period_to, created_at FROM reports ORDER BY id DESC').all();
}

export function getReport(id) {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id);
  if (!row) return null;
  return { ...row, payload: JSON.parse(row.payload) };
}

// ---------------------------------------------------------------- seed
export function seedIfEmpty() {
  const count = db.prepare('SELECT COUNT(*) AS n FROM documents').get().n;
  if (count > 0) return false;

  const iso = (daysAgo, hour = 9) => {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    d.setHours(hour, 15, 0, 0);
    return d.toISOString();
  };

  const docs = [
    {
      title: 'سياسة الخصوصية وحماية البيانات — Privacy & Data Protection Policy',
      source_type: 'policy',
      counterparty: 'Internal',
      owner: 'Data Protection Officer',
      created_at: iso(24),
      text: `سياسة الخصوصية وحماية البيانات الشخصية — إصدار 2025

1. الغرض
تهدف هذه السياسة إلى تنظيم جمع ومعالجة البيانات الشخصية للعملاء والموظفين وفق نظام حماية البيانات الشخصية الصادر من سدايا.

2. الأساس النظامي
نجمع البيانات الشخصية لتنفيذ العقود وتشغيل الخدمات. لا يوجد إشعار خصوصية منشور على الموقع الإلكتروني حالياً، وسيتم إضافته في التحديث القادم.

3. نقل البيانات
تستخدم الشركة منصة سحابية في فرانكفورت لتخزين بيانات العملاء، ويتم نقل البيانات الشخصية خارج المملكة دون موافقة صريحة أو ضمانة معتمدة من سدايا.

4. مشاركة البيانات
يشارك فريق خدمة العملاء بيانات العملاء مع مزود الدعم الخارجي عند الحاجة. يتم مشاركة بيانات شخصية للعملاء عبر البريد الإلكتروني في بعض الحالات.

5. مدة الحفظ
يتم حذف سجلات العملاء بعد 3 سنوات من إغلاق الحساب.

6. المسؤوليات
مسؤول حماية البيانات مسؤول عن مراجعة الطلبات والموافقات.

Privacy and Data Protection Policy — 2025
We collect personal data to deliver services. Personal data of clients is stored on cloud servers in Frankfurt and is transferred outside the Kingdom without an approved safeguard. Client records are deleted after 3 years.`,
    },
    {
      title: 'عقد خدمات تقنية — شركة الباحة للأنظمة / Technology Services Agreement',
      source_type: 'contract',
      counterparty: 'Al-Baha Systems Co.',
      owner: 'Procurement',
      created_at: iso(19),
      text: `اتفاقية خدمات تقنية

الطرف الأول: مجموعة نجوم الصناعية
الطرف الثاني: شركة الباحة للأنظمة

1. النطاق
يقدم المورد خدمات تشغيل وصيانة أنظمة الموارد البشرية، ويقوم بمعالجة البيانات الشخصية للموظفين نيابة عن العميل.

2. الأتعاب
يدفع العميل مبلغ 480,000 ريال سنوياً.

3. المسؤولية
يتحمل العميل مسؤولية غير محدودة عن أي خسائر تنشأ عن استخدام الخدمة، ويقوم بتعويض المورد عن جميع الخسائر والأضرار.

4. القانون والاختصاص
يخضع هذا العقد لقانون إنجلترا وتنظر النزاعات في محاكم لندن.

5. المدة
يتجدد العقد تلقائياً لمدة سنة ما لم يُشعر الطرف الآخر كتابياً قبل 120 يوماً من تاريخ الانتهاء.

Technology Services Agreement
The supplier processes employee personal data. Liability is unlimited and the client indemnifies the supplier for all losses. The agreement is governed by the laws of England and disputes are heard in the courts of London. The contract renews automatically for one year unless 120 days notice is given.`,
    },
    {
      title: 'بريد: بيانات دخول النظام / Email — system access',
      source_type: 'email',
      counterparty: 'IT Support',
      owner: 'IT Support',
      created_at: iso(15),
      text: `From: Faisal Al-Harbi <faisal.h@nujoom.sa>
To: New Hire <newhire@gmail.com>
Subject: Access details for the ERP

Hi,

Welcome aboard. Here are your access details:

Username: admin_erp
Password: Nujoom@2024!

We share the same admin account with the finance team, so please do not change the password. Send the file to my personal email if the VPN is slow.

The ERP is Windows Server 2008 and has no longer been supported since last year. We will apply updates later.

Thanks,
Faisal`,
    },
    {
      title: 'بريد: عميل جديد / Email — new client onboarding',
      source_type: 'email',
      counterparty: 'Alpha Trading FZE',
      owner: 'Sales',
      created_at: iso(11),
      text: `From: Sales Team
To: Compliance
Subject: New client — Alpha Trading FZE (starts today)

The client signed the annual supply contract and wants to start today. KYC documents are not yet received; we will collect them next week.

Payment: 350 thousand riyals in cash on delivery, paid in Dubai. The owner mentioned a bank account in Iran for the second instalment. The client asked us to issue a paper invoice with no VAT number to keep it simple.

They also asked for a 12% agent commission to their local consultant with no contract.

Thanks.`,
    },
    {
      title: 'سياسة الموارد البشرية — HR Policy (leave & probation)',
      source_type: 'policy',
      counterparty: 'Internal',
      owner: 'HR Director',
      created_at: iso(9),
      text: `سياسة الموارد البشرية — الإجازات وفترة التجربة

1. فترة التجربة
تكون فترة التجربة 180 يوماً لكل موظف جديد، ويمكن تمديدها 60 يوماً إضافية.

2. الإجازة السنوية
يستحق الموظف إجازة سنوية مدفوعة 15 يوماً في السنة.

3. العمل الإضافي
يُتوقع من الموظفين إنجاز المهام خارج ساعات العمل. العمل الإضافي بدون مقابل مالي، ويُعتبر جزءاً من الالتزام الوظيفي.

4. الموافقات
تتم الموافقة على الإجازات شفهياً من المدير المباشر.

HR Policy — leave and probation
Probation is 180 days. Annual leave is 15 days. Overtime is unpaid and treated as part of the job. Leave is approved verbally by the line manager.`,
    },
    {
      title: 'فاتورة ضريبية — Invoice INV-2026-0148',
      source_type: 'invoice',
      counterparty: 'Gulf Cement LLC',
      owner: 'Finance',
      created_at: iso(7),
      text: `فاتورة — Invoice INV-2026-0148
التاريخ: 2026-12-03
المورد: مجموعة نجوم الصناعية
العميل: شركة أسمنت الخليج

البيان: توريد حديد تسليح 40 طن
المبلغ قبل الضريبة: 320,000 ريال
ضريبة القيمة المضافة: 48,000 ريال
الإجمالي: 368,000 ريال

ملاحظة: الفاتورة صادرة ورقية بدون رقم ضريبي للمورد، وسيتم إصدار الفاتورة الإلكترونية لاحقاً.

Paper invoice issued without a VAT number for the supplier. The e-invoice will be issued later.`,
    },
    {
      title: 'بريد: مناقصة ministry / Email — tender follow-up',
      source_type: 'email',
      counterparty: 'Government entity',
      owner: 'Business Development',
      created_at: iso(4),
      text: `From: Business Development
To: CEO
Subject: Tender result — next steps

The evaluation committee will decide next week. I met the head of procurement at the ministry. He hinted that a gift for the committee would help our file, and suggested a facilitation payment to speed up the inspection.

We can arrange a 7% commission to the consultant who knows the committee, with no contract and no due diligence to keep it discreet.

Also, the ministry asked for a copy of the signed contract; I will send it from my personal email to save time.

Regards`,
    },
    {
      title: 'عقد إيجار مستودع — Warehouse Lease',
      source_type: 'contract',
      counterparty: 'Jeddah Logistics Park',
      owner: 'Facilities',
      created_at: iso(2),
      text: `عقد إيجار مستودع

المؤجر: حديقة جدة اللوجستية
المستأجر: مجموعة نجوم الصناعية

1. المدة
مدة الإيجار 3 سنوات تبدأ من 2026-12-01.

2. الإيجار
قيمة الإيجار السنوية 1,200,000 ريال تُدفع على أربع دفعات.

3. الإنهاء
يحق لكل طرف إنهاء العقد بإشعار كتابي قبل 30 يوماً.

4. القانون الواجب التطبيق
يخضع العقد لأنظمة المملكة العربية السعودية، وتختص المحاكم التجارية في جدة بالنظر في أي نزاع.

5. المسؤولية
مسؤولية كل طرف محدودة بقيمة الإيجار السنوي.

Warehouse Lease
The lease runs for 3 years. Either party may terminate with 30 days written notice. Saudi law applies and the Commercial Court in Jeddah has jurisdiction. Liability of each party is capped at one year of rent.`,
    },
  ];

  for (const d of docs) addDocument(d);

  // Seed remediation tasks for a few findings so the board has content.
  const pick = (rule) => db.prepare('SELECT id FROM findings WHERE rule_id = ? ORDER BY id LIMIT 1').get(rule);
  const tasks = [
    { rule: 'PDPL-02', owner: 'Data Protection Officer', due_date: addDays(6), status: 'in_progress', notes: 'Reviewing hosting options inside the Kingdom with IT.' },
    { rule: 'BRB-01', owner: 'Integrity Officer', due_date: addDays(2), status: 'pending', notes: 'Tender team briefed. Committee offer to be refused in writing.' },
    { rule: 'ECC-01', owner: 'Head of IT', due_date: addDays(-2), status: 'in_progress', notes: 'Admin account rotation scheduled. Password vault rollout in progress.' },
    { rule: 'CTR-01', owner: 'General Counsel', due_date: addDays(14), status: 'pending', notes: 'Sending liability cap redline to Al-Baha.' },
    { rule: 'ZAT-01', owner: 'Finance Manager', due_date: addDays(9), status: 'pending', notes: 'Reissue the invoice through the ZATCA e-invoicing platform.' },
    { rule: 'LBR-01', owner: 'HR Director', due_date: addDays(20), status: 'pending', notes: 'Policy rewording with legal.' },
  ];
  for (const t of tasks) {
    const f = pick(t.rule);
    if (!f) continue;
    const info = db.prepare('INSERT INTO tasks (finding_id, owner, due_date, status, notes, created_at, updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(f.id, t.owner, t.due_date, t.status, t.notes, now(), now());
    db.prepare('UPDATE findings SET status = ?, updated_at = ? WHERE id = ?').run('in_review', now(), f.id);
    void info;
  }

  logActivity('system', 'Workspace seeded with Saudi demo documents, findings and remediation tasks');
  return true;
}

function addDays(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
}
