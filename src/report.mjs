// Printable audit report (A4, print-ready, bilingual).
import { CATEGORIES } from './rules.mjs';
import { sourceForRule } from './references.mjs';

const sevLabel = { critical: 'حرج / Critical', high: 'عالي / High', medium: 'متوسط / Medium', low: 'منخفض / Low' };
const statusLabel = { open: 'مفتوح / Open', in_review: 'قيد المراجعة / In review', remediated: 'معالج / Remediated', accepted: 'مقبول / Accepted risk' };

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function renderReportHtml(report, ov, categories = CATEGORIES) {
  const r = report.payload;
  const date = new Date(report.created_at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
  const risk = r.riskScore;
  const level = risk >= 70 ? 'critical' : risk >= 45 ? 'high' : risk >= 20 ? 'medium' : 'low';
  const total = r.findings.length;
  const open = (r.byStatus.open || 0) + (r.byStatus.in_review || 0);
  const done = (r.byStatus.remediated || 0) + (r.byStatus.accepted || 0);
  const rate = total ? Math.round((done / total) * 100) : 100;

  const categoryRows = Object.entries(r.byCategory)
    .sort((a, b) => b[1] - a[1])
    .map(([k, n]) => `<tr><td>${esc(categories[k]?.ar || k)} — ${esc(categories[k]?.en || '')}</td><td class="num">${n}</td><td class="num">${total ? Math.round((n / total) * 100) : 0}%</td></tr>`)
    .join('');

  const findingRows = r.findings.map((f, i) => `
    <tr>
      <td class="num">${i + 1}</td>
      <td><strong>${esc(f.title_en)}</strong><br><span class="ar">${esc(f.title_ar)}</span><br><span class="mono">${esc(f.doc_title)}</span></td>
      <td>${esc(f.regulator)}</td>
      <td><span class="pill ${esc(f.severity)}">${esc(sevLabel[f.severity] || f.severity)}</span></td>
      <td>${esc(statusLabel[f.status] || f.status)}</td>
      <td class="evidence">${esc(f.evidence)}</td>
    </tr>`).join('');

  const taskRows = r.tasks.map((t) => `
    <tr>
      <td class="num">#${t.id}</td>
      <td>${esc(t.title_en)}</td>
      <td>${esc(t.owner)}</td>
      <td>${esc(t.due_date || '—')}</td>
      <td>${esc(t.status)}</td>
      <td>${esc(t.notes || '')}</td>
    </tr>`).join('');

  const usedSources = new Map();
  for (const f of r.findings) {
    const s = sourceForRule(f.rule_id);
    if (s) usedSources.set(s.id, s);
  }
  const sourceRows = [...usedSources.values()]
    .map((s) => `<tr><td>${esc(s.title_ar)}<br><span class="ar">${esc(s.title_en)}</span></td><td>${esc(s.regulator)}</td><td class="mono">${esc(s.url)}</td></tr>`)
    .join('');

  const docRows = r.documents.map((d) => `
    <tr><td>${esc(d.title)}</td><td>${esc(d.source_type)}</td><td>${esc(d.counterparty || '—')}</td><td class="num">${d.risk_score}</td><td>${esc((d.created_at || '').slice(0, 10))}</td></tr>`).join('');

  return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<title>${esc(report.title)}</title>
<style>
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #14201a; margin: 0; background: #eef1ef; }
  .toolbar { position: sticky; top: 0; background: #0e3b2e; color: #fff; padding: 10px 24px; display: flex; gap: 12px; align-items: center; justify-content: space-between; }
  .toolbar button { background: #c9a227; border: 0; color: #14201a; font-weight: 700; padding: 8px 18px; border-radius: 6px; cursor: pointer; }
  .page { background: #fff; width: 210mm; min-height: 297mm; margin: 20px auto; padding: 18mm 16mm; box-shadow: 0 8px 30px rgba(0,0,0,.12); }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #0e3b2e; padding-bottom: 12px; }
  .brand { display: flex; gap: 10px; align-items: center; }
  .logo { width: 44px; height: 44px; border-radius: 10px; background: #0e3b2e; color: #c9a227; display: grid; place-items: center; font-weight: 800; font-size: 20px; }
  h1 { font-size: 22px; margin: 0 0 4px; }
  h2 { font-size: 15px; margin: 26px 0 8px; color: #0e3b2e; border-inline-start: 4px solid #c9a227; padding-inline-start: 8px; }
  .muted { color: #5b6b62; font-size: 11px; }
  .card .grid-period { font-size: 12px; font-weight: 600; white-space: nowrap; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 18px; }
  .card { border: 1px solid #d8e0db; border-radius: 8px; padding: 10px 12px; }
  .card .k { font-size: 11px; color: #5b6b62; }
  .card .v { font-size: 22px; font-weight: 700; }
  .riskline { display: flex; gap: 16px; align-items: center; margin-top: 16px; }
  .riskline > div:last-child { min-width: 0; }
  .gauge { flex: 0 0 74px; width: 74px; height: 74px; border-radius: 50%; display: grid; place-items: center; font-weight: 800; font-size: 22px;
    background: conic-gradient(${level === 'critical' ? '#b91c1c' : level === 'high' ? '#c2410c' : level === 'medium' ? '#a16207' : '#15803d'} ${risk * 3.6}deg, #e6ebe8 0); }
  .gauge span { width: 56px; height: 56px; border-radius: 50%; background: #fff; display: grid; place-items: center; }
  table { width: 100%; border-collapse: collapse; font-size: 10.5px; margin-top: 6px; }
  th { background: #0e3b2e; color: #fff; text-align: start; padding: 6px 7px; font-weight: 600; }
  td { border-bottom: 1px solid #e3e8e5; padding: 6px 7px; vertical-align: top; }
  tr:nth-child(even) td { background: #f7f9f8; }
  .num { text-align: center; white-space: nowrap; }
  .mono { font-family: ui-monospace, Consolas, monospace; font-size: 9.5px; color: #5b6b62; }
  .ar { color: #5b6b62; }
  .pill { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 9.5px; color: #fff; white-space: nowrap; }
  .pill.critical { background: #b91c1c; } .pill.high { background: #c2410c; } .pill.medium { background: #a16207; } .pill.low { background: #475569; }
  .evidence { font-size: 10px; color: #33463c; max-width: 62mm; }
  .callout { border: 1px solid #d8e0db; border-inline-start: 4px solid #0e3b2e; background: #f7f9f8; padding: 10px 12px; border-radius: 6px; font-size: 12px; line-height: 1.7; }
  footer { margin-top: 26px; border-top: 1px solid #d8e0db; padding-top: 8px; display: flex; justify-content: space-between; font-size: 10px; color: #5b6b62; }
  @media print {
    body { background: #fff; }
    .toolbar { display: none; }
    .page { box-shadow: none; margin: 0; width: auto; min-height: auto; padding: 12mm; }
    h2 { break-after: avoid; }
    tr { break-inside: avoid; }
  }
</style>
</head>
<body>
<div class="toolbar">
  <div>${esc(report.title)} — <span style="opacity:.75">${esc(date)}</span></div>
  <button onclick="window.print()">طباعة / حفظ PDF — Print / Save PDF</button>
</div>
<div class="page">
  <header>
    <div class="brand">
      <div class="logo">ر</div>
      <div>
        <h1>تقرير التدقيق والامتثال — Compliance Audit Report</h1>
        <div class="muted">${esc(report.title)}</div>
      </div>
    </div>
    <div style="text-align:end">
      <div><strong>${esc(ov.company.name_ar)}</strong></div>
      <div class="muted">${esc(ov.company.name_en)}</div>
      <div class="muted">س.ت ${esc(ov.company.cr)} · الرقم الضريبي ${esc(ov.company.vat)}</div>
    </div>
  </header>

  <div class="grid">
    <div class="card"><div class="k">الفترة / Period</div><div class="grid-period">${esc(r.period.from)} → ${esc(r.period.to)}</div></div>
    <div class="card"><div class="k">المستندات / Documents</div><div class="v">${r.documents.length}</div></div>
    <div class="card"><div class="k">المخالفات / Findings</div><div class="v">${total}</div></div>
    <div class="card"><div class="k">نسبة المعالجة / Remediation</div><div class="v">${rate}%</div></div>
  </div>

  <div class="riskline">
    <div class="gauge"><span>${risk}</span></div>
    <div>
      <div style="font-weight:700">درجة المخاطر الحالية — Current risk score: ${risk}/100</div>
      <div class="muted">المفتوح: ${open} · المعالج: ${done} · حرج: ${r.bySeverity.critical} · عالي: ${r.bySeverity.high} · متوسط: ${r.bySeverity.medium} · منخفض: ${r.bySeverity.low}</div>
    </div>
  </div>

  <h2>1. الملخص التنفيذي — Executive summary</h2>
  <div class="callout">
    ${esc(report.payload.conclusion) || `تم تحليل ${r.documents.length} مستنداً ومراسلة، وسُجلت ${total} مخالفة محتملة. ${open} مخالفة ما زالت مفتوحة و${done} تمت معالجتها. أعلى المخاطر تتركز في: ${esc(Object.entries(r.byCategory).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k])=>categories[k]?.en || k).join(', '))}.`}
  </div>

  <h2>2. توزيع المخاطر — Risk distribution</h2>
  <table>
    <thead><tr><th>الفئة / Category</th><th class="num">العدد</th><th class="num">النسبة</th></tr></thead>
    <tbody>${categoryRows || '<tr><td colspan="3">لا توجد بيانات</td></tr>'}</tbody>
  </table>

  <h2>3. السجل التفصيلي للمخالفات — Finding register</h2>
  <table>
    <thead><tr><th class="num">#</th><th>المخالفة / Finding</th><th>الجهة / Regulator</th><th>الخطورة</th><th>الحالة</th><th>الدليل / Evidence</th></tr></thead>
    <tbody>${findingRows || '<tr><td colspan="6">لا توجد مخالفات في هذه الفترة</td></tr>'}</tbody>
  </table>

  <h2>4. خطة المعالجة — Remediation plan</h2>
  <table>
    <thead><tr><th class="num">Task</th><th>المخالفة / Finding</th><th>المسؤول / Owner</th><th>الاستحقاق</th><th>الحالة</th><th>ملاحظات</th></tr></thead>
    <tbody>${taskRows || '<tr><td colspan="6">لا توجد مهام معالجة</td></tr>'}</tbody>
  </table>

  <h2>5. المستندات المشمولة — Documents in scope</h2>
  <table>
    <thead><tr><th>المستند / Document</th><th>النوع</th><th>الطرف / Counterparty</th><th class="num">الخطورة</th><th>التاريخ</th></tr></thead>
    <tbody>${docRows || '<tr><td colspan="5">لا توجد مستندات</td></tr>'}</tbody>
  </table>

  <h2>6. المصادر النظامية — Regulatory sources</h2>
  <table>
    <thead><tr><th>الوثيقة / Source document</th><th>الجهة / Regulator</th><th>الرابط / Link</th></tr></thead>
    <tbody>${sourceRows || '<tr><td colspan="3">لا توجد مصادر مرتبطة</td></tr>'}</tbody>
  </table>

  <h2>7. الخلاصة والتوصيات — Conclusion and recommendations</h2>
  <div class="callout">
    يوصى بإغلاق المخالفات الحرجة خلال 7 أيام من تاريخ هذا التقرير، ومراجعة السياسات ذات الصلة مع المستشار القانوني.
    يجب رفع هذا التقرير إلى لجنة المخاطر، وحفظ نسخة في سجل الالتزام.<br>
    <span class="muted">Close critical findings within 7 days. Review related policies with legal counsel. Report to the risk committee and keep a copy in the compliance register.</span>
  </div>

  <footer>
    <div>أُنشئ آلياً بواسطة رقيب — Compliance &amp; Risk Monitoring · ${esc(date)}</div>
    <div>تقرير رقم ${report.id}</div>
  </footer>
</div>
</body>
</html>`;
}
