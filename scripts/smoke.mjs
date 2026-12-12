// Manual smoke test against a running server.
//   node scripts/smoke.mjs [http://127.0.0.1:4173]
const base = (process.argv[2] || 'http://127.0.0.1:4173').replace(/\/$/, '');
const results = [];

async function call(label, path, options = {}) {
  const res = await fetch(base + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const type = res.headers.get('content-type') || '';
  const body = type.includes('json') ? await res.json() : await res.text();
  results.push({ label, status: res.status, ok: res.ok, body });
  return { res, body };
}

const head = await call('health', '/api/health');
console.log('health', head.res.status, head.body.status);

await call('settings write', '/api/settings', {
  method: 'PATCH',
  body: JSON.stringify({ company_name_ar: 'مجموعة نجوم الصناعية', cr: '1010123456' }),
});

await call('custom rule list', '/api/rules/custom');
await call('custom rule create', '/api/rules/custom', {
  method: 'POST',
  body: JSON.stringify({
    rule_id: 'SMOKE-1', category: 'contracts', severity: 'medium',
    title_ar: 'بند جزاء غير موجود', title_en: 'No penalty clause',
    patterns: ['no penalty clause'], recommendation_ar: 'أضف بند جزاء',
  }),
});

const bulk = await call('bulk import', '/api/documents/bulk', {
  method: 'POST',
  body: JSON.stringify({
    files: [
      { title: 'Bulk A', text: 'Use this password: Bulk@1234 and send it to my personal email.' },
      { title: 'Bulk B', text: 'Weekly meeting notes for the operations team are attached.' },
      { title: 'Contract C', text: 'This contract has no penalty clause and a confidentiality clause and a termination clause.' },
    ],
  }),
});
console.log('bulk imported', bulk.body.imported?.length, 'of', bulk.body.total);

const contract = bulk.body.imported?.find((x) => x.title === 'Contract C');
if (contract) {
  const doc = await call('document detail', `/api/documents/${contract.id}`);
  const custom = (doc.body.findings || []).find((f) => f.rule_id === 'SMOKE-1');
  console.log('custom rule fired:', !!custom);
  await call('document edit', `/api/documents/${contract.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ text: 'Clean text for this contract, with a confidentiality clause and a termination clause and no other content.' }),
  });
  const after = await call('document after edit', `/api/documents/${contract.id}`);
  console.log('rule findings after edit:', after.body.findings.filter((f) => f.source === 'rule').length);
  await call('document delete', `/api/documents/${contract.id}`, { method: 'DELETE' });
}

const rep = await call('report create', '/api/reports', {
  method: 'POST',
  body: JSON.stringify({ title: 'تقرير اختبار / Smoke report' }),
});
if (rep.body.id) {
  const pdf = await fetch(`${base}/api/reports/${rep.body.id}/pdf`);
  const buf = Buffer.from(await pdf.arrayBuffer());
  results.push({ label: 'report pdf', status: pdf.status, ok: pdf.ok, body: `${buf.length} bytes` });
  console.log('pdf', pdf.status, `${(buf.length / 1024).toFixed(0)} KB`, buf.subarray(0, 5).toString());
}

for (const r of results) {
  console.log(`${r.ok ? 'ok  ' : 'FAIL'} ${r.status}  ${r.label}`);
}
const failed = results.filter((r) => !r.ok);
console.log(failed.length ? `${failed.length} failed` : 'all checks passed');
process.exit(failed.length ? 1 : 0);
