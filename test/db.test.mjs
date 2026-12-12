// Storage and workflow tests. Uses a temporary database folder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'raqib-test-'));
process.env.RAQIB_DATA = dir;

const {
  addDocument, updateDocument, deleteDocument, getDocument, listFindings,
  createTask, updateTask, getSettings, saveSettings, overview,
  createCustomRule, deleteCustomRule, listCustomRules,
} = await import('../src/db.mjs');

const EMAIL = `From: it@example.sa
Subject: Access

Use this password: Welcome@2025
The system is Windows Server 2008 and is unsupported.`;

test('a document is scanned and findings are stored', () => {
  const out = addDocument({ title: 'Access email', source_type: 'email', text: EMAIL });
  assert.ok(out.id > 0);
  assert.ok(out.findingCount >= 2);
  const doc = getDocument(out.id);
  assert.equal(doc.title, 'Access email');
  assert.ok(doc.findings.some((f) => f.rule_id === 'ECC-01'));
  assert.ok(doc.findings.every((f) => f.source === 'rule'));
  assert.equal(doc.risk_score, out.riskScore);
});

test('every finding keeps evidence from the document', () => {
  const docs = listFindings({ status: 'all' });
  for (const f of docs) {
    assert.ok(f.evidence && f.evidence.length > 5);
  }
});

test('editing a document re-runs the rules and drops stale findings', () => {
  const out = addDocument({ title: 'Draft', source_type: 'email', text: 'Use this password: Test@1234' });
  const before = getDocument(out.id).findings.map((f) => f.rule_id);
  assert.ok(before.includes('ECC-01'));

  updateDocument(out.id, { text: 'Weekly meeting moved to Tuesday at 10:00 in room 3.' });
  const after = getDocument(out.id).findings.map((f) => f.rule_id);
  assert.ok(!after.includes('ECC-01'));
  assert.equal(after.length, 0);
});

test('rejects an empty edit', () => {
  const out = addDocument({ title: 'Short', source_type: 'document', text: 'This document has enough text to pass the minimum.' });
  assert.throws(() => updateDocument(out.id, { text: 'too short' }), /too short/);
});

test('deleting a document removes its findings and tasks', () => {
  const out = addDocument({ title: 'To delete', source_type: 'email', text: 'Use this password: Delete@1234' });
  const finding = getDocument(out.id).findings[0];
  createTask({ finding_id: finding.id, owner: 'IT', due_date: '2030-01-01' });
  assert.equal(deleteDocument(out.id), true);
  assert.equal(getDocument(out.id), null);
  assert.equal(listFindings({ status: 'all', doc_id: out.id }).length, 0);
});

test('closing a task marks the finding as remediated', () => {
  const out = addDocument({ title: 'Task flow', source_type: 'email', text: 'You may pay in cash 500 thousand riyals.' });
  const finding = getDocument(out.id).findings[0];
  const task = createTask({ finding_id: finding.id, owner: 'Finance', due_date: '2030-01-01' });
  updateTask(task.id, { status: 'done' });
  const after = getDocument(out.id).findings.find((f) => f.id === finding.id);
  assert.equal(after.status, 'remediated');
});

test('company settings feed the overview', () => {
  const before = getSettings();
  assert.ok(before.company_name_en);
  saveSettings({ company_name_en: 'Test Company LLC', cr: '1234' });
  const built = overview();
  assert.equal(built.company.name_en, 'Test Company LLC');
  assert.equal(built.company.cr, '1234');
});

test('a custom rule adds findings and can be removed', () => {
  createCustomRule({
    rule_id: 'CUS-01',
    category: 'contracts',
    severity: 'medium',
    title_ar: 'لا يوجد بند جزاء',
    title_en: 'No penalty clause',
    patterns: ['penalty clause', 'بند الجزاء'],
  });
  assert.ok(listCustomRules().some((r) => r.rule_id === 'CUS-01'));

  const out = addDocument({
    title: 'Sale contract',
    source_type: 'contract',
    text: 'This contract sells 10 trucks for 2 million riyals. There is no penalty clause in this agreement. It has a confidentiality clause and a termination clause.',
  });
  assert.ok(getDocument(out.id).findings.some((f) => f.rule_id === 'CUS-01'));

  deleteCustomRule('CUS-01');
  assert.ok(!listCustomRules().some((r) => r.rule_id === 'CUS-01'));
});

test('a bad regular expression is rejected', () => {
  assert.throws(() => createCustomRule({
    rule_id: 'BAD-1', category: 'contracts', severity: 'high',
    title_ar: 'نمط خطأ', patterns: ['([a-z'],
  }), /Invalid pattern/);
});

test.after(async () => {
  const { db } = await import('../src/db.mjs');
  try { db.close(); } catch { /* already closed */ }
  for (let i = 0; i < 5; i += 1) {
    try { fs.rmSync(dir, { recursive: true, force: true }); return; } catch { await new Promise((r) => setTimeout(r, 100)); }
  }
});
