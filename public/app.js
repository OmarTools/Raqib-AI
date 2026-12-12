// Raqib UI — vanilla JS, no build step.
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const state = { overview: null, documents: [], findings: [], tasks: [], reports: [], categories: {}, filters: { status: 'open', severity: 'all', category: 'all', q: '' } };

const SEV = { critical: 'حرج / Critical', high: 'عالي / High', medium: 'متوسط / Medium', low: 'منخفض / Low' };
const STATUS = { open: 'مفتوح / Open', in_review: 'قيد المراجعة / In review', remediated: 'معالج / Remediated', accepted: 'مقبول / Accepted risk' };
const TASK_STATUS = { pending: 'بالانتظار / Pending', in_progress: 'قيد التنفيذ / In progress', done: 'مكتمل / Done' };
const TYPE_LABEL = { policy: 'سياسة / Policy', contract: 'عقد / Contract', email: 'بريد / Email', chat: 'محادثة / Chat', invoice: 'فاتورة / Invoice', document: 'مستند / Document' };
const TYPE_ICON = { policy: '📘', contract: '📄', email: '✉️', chat: '💬', invoice: '🧾', document: '📁' };
const SEV_COLOR = { critical: 'var(--critical)', high: 'var(--high)', medium: 'var(--medium)', low: 'var(--low)' };

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
const catLabel = (k) => state.categories[k] ? `${state.categories[k].ar} · ${state.categories[k].en}` : k;

function toast(msg, isErr = false) {
  const el = $('#toast');
  el.textContent = msg;
  el.className = 'toast' + (isErr ? ' err' : '');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.add('hidden'), 3200);
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function highlight(evidence, match) {
  const e = esc(evidence || '');
  if (!match) return e;
  const m = esc(match);
  const i = e.toLowerCase().indexOf(m.toLowerCase());
  if (i < 0) return e;
  return `${e.slice(0, i)}<mark>${e.slice(i, i + m.length)}</mark>${e.slice(i + m.length)}`;
}

// ---------------------------------------------------------------- navigation
const VIEWS = {
  overview: { title: 'لوحة المخاطر', sub: 'Risk overview · continuous monitoring of documents and messages', render: renderOverview },
  documents: { title: 'المستندات والمراسلات', sub: 'Documents & messages · addition, scanning and history', render: renderDocuments },
  findings: { title: 'المخالفات المحتملة', sub: 'Findings · every flag with its evidence and regulator reference', render: renderFindings },
  remediation: { title: 'متابعة المعالجة', sub: 'Remediation · owners, due dates and status', render: renderRemediation },
  reports: { title: 'تقارير التدقيق', sub: 'Audit reports · generate, review and print', render: renderReports },
  rules: { title: 'القواعد', sub: 'Rules · built-in checks and your own pattern rules', render: renderRules },
  settings: { title: 'الإعدادات', sub: 'Settings · company profile and access', render: renderSettings },
};

async function show(view) {
  $$('.nav-item').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $$('.view').forEach((v) => v.classList.add('hidden'));
  $(`#view-${view}`).classList.remove('hidden');
  $('#view-title').textContent = VIEWS[view].title;
  $('#view-sub').textContent = VIEWS[view].sub;
  await VIEWS[view].render();
}

async function refreshOverview() {
  state.overview = await api('/api/overview');
  state.categories = state.overview.categories || {};
  const c = state.overview.company;
  if (c) {
    $('#company-ar').textContent = c.name_ar;
    $('#company-en').textContent = [c.name_en, c.cr].filter(Boolean).join(' · ');
  }
  if (state.ruleTotal === undefined) {
    try {
      const [bi, cu] = await Promise.all([api('/api/rules'), api('/api/rules/custom')]);
      state.ruleTotal = bi.rules.length + cu.length;
    } catch { state.ruleTotal = 26; }
  }
  const rc = $('#rule-count');
  if (rc) rc.textContent = `Rule engine active · ${state.ruleTotal} rules`;
}

// ---------------------------------------------------------------- overview
async function renderOverview() {
  await refreshOverview();
  const o = state.overview;
  const sev = o.bySeverity;
  const cats = Object.entries(o.byCategory).sort((a, b) => b[1] - a[1]);
  const maxCat = Math.max(1, ...cats.map(([, n]) => n));
  const levelText = { critical: 'خطر حرج / Critical', high: 'خطر عالي / High', medium: 'متوسط / Medium', low: 'منخفض / Low' }[o.riskLevel];
  const gaugeColor = o.riskLevel === 'critical' ? 'var(--critical)' : o.riskLevel === 'high' ? 'var(--high)' : o.riskLevel === 'medium' ? 'var(--medium)' : '#15803d';

  $('#view-overview').innerHTML = `
    <div class="kpis">
      <div class="card kpi risk">
        <div class="label"><span>درجة المخاطر · Risk score</span><span class="badge ${o.riskLevel === 'low' ? 'green' : o.riskLevel === 'medium' ? 'amber' : 'red'}">${o.riskLevel.toUpperCase()}</span></div>
        <div class="value">${o.riskScore}<span style="font-size:15px;color:var(--muted)">/100</span></div>
        <div class="hint">From open findings, weighted by severity</div>
      </div>
      <div class="card kpi open-k">
        <div class="label"><span>مخالفات مفتوحة · Open findings</span></div>
        <div class="value">${o.openFindings}</div>
        <div class="hint">${sev.critical} حرجة · ${sev.high} عالية · ${sev.medium} متوسطة</div>
      </div>
      <div class="card kpi docs">
        <div class="label"><span>مستندات مراقبة · Monitored documents</span></div>
        <div class="value">${o.documents}</div>
        <div class="hint">Policies, contracts and communications</div>
      </div>
      <div class="card kpi rate">
        <div class="label"><span>نسبة المعالجة · Remediation rate</span></div>
        <div class="value">${o.complianceRate}%</div>
        <div class="hint">${o.tasks.overdue} مهمة متأخرة · ${o.tasks.overdue} overdue tasks</div>
      </div>
    </div>

    <div class="overview-grid">
      <div class="card gauge-wrap">
        <div class="section-label" style="align-self:flex-start">الوضع العام · Overall posture</div>
        <div class="gauge" style="--v:${o.riskScore};--gcolor:${gaugeColor}">
          <div class="inner"><div class="num">${o.riskScore}</div><div class="of">مؤشر المخاطر</div></div>
        </div>
        <div class="gauge-level ${o.riskLevel}">${levelText}</div>
        <div class="muted" style="text-align:center">يُحدّث فوراً عند إضافة مستند أو إغلاق مخالفة.<br>Updates instantly on each document or closure.</div>
        <div class="sev-legend">
          ${['critical', 'high', 'medium', 'low'].map((s) => `
            <div class="row"><span class="swatch" style="background:${SEV_COLOR[s]}"></span>${SEV[s]}<span class="count" style="color:${SEV_COLOR[s]}">${sev[s] || 0}</span></div>`).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>المخاطر حسب الفئة</h3><div class="sub">Risk by framework area</div></div></div>
        <div class="card-pad bars">
          ${cats.length ? cats.map(([k, n]) => `
            <div class="bar-row">
              <div>${esc(state.categories[k]?.ar || k)}<div class="ar">${esc(state.categories[k]?.en || '')}</div></div>
              <div class="bar-track"><div class="bar-fill" style="width:${(n / maxCat) * 100}%;background:${state.categories[k]?.color || 'var(--green-700)'}"></div></div>
              <div class="count">${n}</div>
            </div>`).join('') : '<div class="empty">لا توجد مخالفات · No findings yet</div>'}
        </div>
      </div>
    </div>

    <div class="overview-grid-2">
      <div class="card">
        <div class="card-head"><div><h3>أهم المخاطر المفتوحة</h3><div class="sub">Top open findings</div></div>
          <button class="btn ghost sm" onclick="show('findings')">عرض الكل</button></div>
        <div class="table-wrap">
          <table class="data"><tbody>
            ${o.topFindings.length ? o.topFindings.map((f) => `
              <tr class="clickable" onclick="openFinding(${f.id})">
                <td style="width:74px"><span class="pill ${f.severity}">${SEV[f.severity].split(' / ')[0]}</span></td>
                <td><div class="cell-title">${esc(f.title_ar)}</div><div class="cell-sub">${esc(f.title_en)} · ${esc(f.doc_title)}</div></td>
                <td class="cell-sub" style="white-space:nowrap">${esc(f.regulator || '')}</td>
              </tr>`).join('') : '<tr><td class="empty">لا توجد مخالفات مفتوحة · No open findings</td></tr>'}
          </tbody></table>
        </div>
      </div>

      <div class="card">
        <div class="card-head"><div><h3>آخر الحركات</h3><div class="sub">Recent activity</div></div></div>
        <div class="card-pad" style="display:flex;flex-direction:column;gap:12px">
          ${o.recentActivity.map((a) => `
            <div style="display:flex;gap:10px;font-size:12.5px">
              <span style="width:8px;height:8px;border-radius:50%;margin-top:5px;background:${a.kind === 'document' ? 'var(--green-700)' : a.kind === 'task' ? 'var(--gold)' : a.kind === 'report' ? '#2563eb' : 'var(--muted)'};flex:0 0 8px"></span>
              <div><div>${esc(a.message)}</div><div class="cell-sub">${fmtDate(a.ts)}</div></div>
            </div>`).join('') || '<div class="empty">لا توجد حركات</div>'}
        </div>
      </div>
    </div>
  `;
}

// ---------------------------------------------------------------- documents
async function renderDocuments() {
  state.documents = await api('/api/documents');
  if (!state.overview) await refreshOverview();
  const cats = state.categories;
  void cats;
  $('#view-documents').innerHTML = `
    <div class="filters">
      <input id="doc-search" placeholder="بحث في المستندات / Search documents">
      <div class="spacer"></div>
      <button class="btn primary sm" onclick="openDocModal()">+ إضافة مستند / Add document</button>
    </div>
    <div class="docs-grid" id="docs-grid"></div>
  `;
  const draw = (q = '') => {
    const list = state.documents.filter((d) => !q || (d.title + d.counterparty + d.owner).toLowerCase().includes(q.toLowerCase()));
    $('#docs-grid').innerHTML = list.length ? list.map((d) => {
      const sev = d.severity_top || '';
      void sev;
      const color = d.risk_score >= 70 ? 'var(--critical)' : d.risk_score >= 45 ? 'var(--high)' : d.risk_score >= 20 ? 'var(--medium)' : '#15803d';
      return `
      <div class="card doc-card" onclick="openDocument(${d.id})">
        <div class="doc-top">
          <div class="type-icon">${TYPE_ICON[d.source_type] || '📁'}</div>
          <div>
            <div class="doc-title">${esc(d.title)}</div>
            <div class="doc-meta"><span>${esc(TYPE_LABEL[d.source_type] || d.source_type)}</span><span>·</span><span>${esc(d.counterparty || '—')}</span></div>
          </div>
        </div>
        <div class="score">
          <div class="mini"><i style="width:${d.risk_score}%;background:${color}"></i></div>
          <span>${d.risk_score}/100</span>
          <span class="muted" style="margin-inline-start:auto">${d.severe_count ? d.severe_count + ' خطرة' : ''}</span>
        </div>
        <div class="doc-foot">
          <span class="muted">${fmtDate(d.created_at)} · ${esc(d.owner || '')}</span>
          <span class="pill ${d.finding_count ? (d.severe_count ? 'open' : 'medium') : 'remediated'}">${d.finding_count} مخالفة</span>
        </div>
      </div>`;
    }).join('') : '<div class="empty">لا توجد مستندات. أضف مستنداً لبدء المراقبة.<br>No documents. Add one to start monitoring.</div>';
  };
  draw();
  $('#doc-search').addEventListener('input', (e) => draw(e.target.value));
}

async function openDocument(id) {
  const doc = await api(`/api/documents/${id}`);
  const findings = doc.findings || [];
  openDrawer(`
    <div>
      <div class="section-label">${esc(TYPE_LABEL[doc.source_type] || doc.source_type)} · ${fmtDate(doc.created_at)}</div>
      <h3>${esc(doc.title)}</h3>
      <div class="muted" style="margin-top:4px">${esc(doc.counterparty || '')} ${doc.owner ? '· ' + esc(doc.owner) : ''} · Risk ${doc.risk_score}/100</div>
    </div>
    <div><div class="section-label">المخالفات المرصودة / Findings (${findings.length})</div>
      <div style="display:flex;flex-direction:column;gap:8px">
        ${findings.length ? findings.map((f) => `
          <div class="card" style="padding:11px 13px;cursor:pointer" onclick="openFinding(${f.id})">
            <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
              <span class="pill ${f.severity}">${SEV[f.severity].split(' / ')[0]}</span>
              <span class="tag">${esc(f.rule_id)}</span>
            </div>
            <div class="cell-title" style="margin-top:6px">${esc(f.title_ar)}</div>
            <div class="cell-sub">${esc(f.title_en)}</div>
          </div>`).join('') : '<div class="empty">لا توجد مخالفات · No findings</div>'}
      </div>
    </div>
    <div style="display:flex;gap:8px">
      <button class="btn ghost sm" onclick="editDocument(${doc.id})">تعديل وإعادة الفحص / Edit &amp; rescan</button>
      <button class="btn ghost sm" onclick="deleteDocument(${doc.id})" style="color:var(--critical)">حذف / Delete</button>
    </div>
    <div class="card card-pad" style="display:flex;flex-direction:column;gap:8px">
      <div class="section-label" style="margin:0">المراجع الآلي بالذكاء الاصطناعي / Local AI reviewer</div>
      <div class="muted">يقرأ المستند على هذا الجهاز فقط. كل اقتباس يُطابق مع النص قبل قبول المخالفة.</div>
      <div style="display:flex;gap:8px;align-items:center">
        <button class="btn primary sm" id="ai-run" onclick="runAiReview(${doc.id})">تشغيل المراجع الآلي / Run AI review</button>
        <span class="muted" id="ai-out">${doc.ai_reviewed_at ? 'آخر مراجعة: ' + fmtDate(doc.ai_reviewed_at) : 'لم تُجرَ مراجعة بعد'}</span>
      </div>
    </div>
    <div><div class="section-label">النص المحلل / Analyzed text</div>
      <div class="evidence-box" style="white-space:pre-wrap;max-height:340px;overflow:auto">${esc(doc.text)}</div>
    </div>
  `);
}

async function runAiReview(docId) {
  const btn = $('#ai-run');
  const out = $('#ai-out');
  if (btn) { btn.disabled = true; btn.textContent = 'جارٍ التحليل… / Reviewing…'; }
  if (out) out.textContent = 'الموديل يعمل محلياً. قد يستغرق دقيقة…';
  try {
    const res = await api(`/api/documents/${docId}/ai-review`, { method: 'POST' });
    const s = res.stats || {};
    toast(`المراجع الآلي: ${res.added} مخالفة جديدة · ${res.agreed} توافق مع القواعد`);
    openDocument(docId);
    if (state.overview) await refreshOverview();
    void s;
  } catch (err) {
    toast(err.message, true);
    if (btn) { btn.disabled = false; btn.textContent = 'تشغيل المراجع الآلي / Run AI review'; }
    if (out) out.textContent = err.message;
  }
}

// ---------------------------------------------------------------- findings
async function renderFindings() {
  if (!state.overview) await refreshOverview();
  const f = state.filters;
  const params = new URLSearchParams({ status: f.status, severity: f.severity, category: f.category, q: f.q || '' });
  state.findings = await api(`/api/findings?${params}`);

  $('#view-findings').innerHTML = `
    <div class="filters">
      <input id="f-search" value="${esc(f.q || '')}" placeholder="بحث في المخالفات والأدلة / Search findings">
      <select id="f-status">
        ${['open', 'in_review', 'remediated', 'accepted', 'all'].map((s) => `<option value="${s}" ${f.status === s ? 'selected' : ''}>${s === 'all' ? 'كل الحالات / All statuses' : STATUS[s]}</option>`).join('')}
      </select>
      <select id="f-sev">
        <option value="all">كل الدرجات / All severities</option>
        ${['critical', 'high', 'medium', 'low'].map((s) => `<option value="${s}" ${f.severity === s ? 'selected' : ''}>${SEV[s]}</option>`).join('')}
      </select>
      <select id="f-cat">
        <option value="all">كل الفئات / All categories</option>
        ${Object.entries(state.categories).map(([k, c]) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${c.ar} · ${c.en}</option>`).join('')}
      </select>
      <div class="spacer"></div>
      <span class="muted">${state.findings.length} مخالفة / findings</span>
    </div>
    <div class="card">
      <div class="table-wrap">
        ${state.findings.length ? state.findings.map((x) => `
          <div class="finding-row clickable" onclick="openFinding(${x.id})" style="cursor:pointer">
            <div class="sev-stripe" style="background:${SEV_COLOR[x.severity]}"></div>
            <div>
              <div class="cell-title">${esc(x.title_ar)}</div>
              <div class="cell-sub">${esc(x.title_en)} · ${esc(x.doc_title)}</div>
            </div>
            <div class="cell-sub hide-sm">${esc(x.regulator || '')}<div class="cell-sub">${esc(catLabel(x.category))}</div></div>
            <div class="hide-sm"><span class="pill ${x.severity}">${SEV[x.severity].split(' / ')[0]}</span></div>
            <div class="hide-sm"><span class="pill ${x.status}">${STATUS[x.status]?.split(' / ')[0] || x.status}</span></div>
            <div class="arrow hide-sm">‹</div>
          </div>`).join('') : '<div class="empty">لا توجد مخالفات مطابقة للفلتر.<br>No findings match this filter.</div>'}
      </div>
    </div>
  `;
  const rerender = () => { renderFindings(); };
  $('#f-search').addEventListener('change', (e) => { state.filters.q = e.target.value; rerender(); });
  $('#f-search').addEventListener('keydown', (e) => { if (e.key === 'Enter') { state.filters.q = e.target.value; rerender(); } });
  $('#f-status').addEventListener('change', (e) => { state.filters.status = e.target.value; rerender(); });
  $('#f-sev').addEventListener('change', (e) => { state.filters.severity = e.target.value; rerender(); });
  $('#f-cat').addEventListener('change', (e) => { state.filters.category = e.target.value; rerender(); });
}

async function openFinding(id) {
  const f = await api(`/api/findings/${id}`);
  const tomorrow = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  openDrawer(`
    <div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px">
        <span class="pill ${f.severity}">${SEV[f.severity]}</span>
        <span class="pill ${f.status}">${STATUS[f.status]}</span>
        <span class="tag">${esc(f.rule_id)}</span>
        ${f.source === 'ai' ? '<span class="tag" style="background:#eef2ff;color:#3730a3;border-color:#c7d2fe">AI · مراجعة آلية</span>' : ''}
        <span class="tag">${Math.round((f.confidence || 0) * 100)}% confidence</span>
      </div>
      <h3>${esc(f.title_ar)}</h3>
      <div class="muted" style="margin-top:4px">${esc(f.title_en)}</div>
    </div>
    <div class="evidence-box">
      <div class="section-label">الدليل من المستند / Evidence</div>
      <div style="margin-top:4px">"${highlight(f.evidence, f.match_text)}"</div>
      <div class="muted" style="margin-top:8px">المصدر: ${esc(f.doc_title)} · ${esc(TYPE_LABEL[f.doc_type] || f.doc_type)} · ${f.mentions} mention(s)</div>
    </div>
    <div>
      <div class="section-label">لماذا يمثل خطراً / Why this is a risk</div>
      <div style="line-height:1.8">${esc(f.description_ar)}</div>
      <div class="muted" style="margin-top:6px;line-height:1.7">${esc(f.description_en)}</div>
    </div>
    <div>
      <div class="section-label">الإجراء المطلوب / Recommended action</div>
      <div style="line-height:1.8">${esc(f.recommendation_ar)}</div>
      <div class="muted" style="margin-top:6px;line-height:1.7">${esc(f.recommendation_en)}</div>
    </div>
    <dl class="kv">
      <dt>الجهة الرقابية</dt><dd>${esc(f.regulator || '—')}</dd>
      <dt>المصدر الرسمي</dt><dd>${f.official_source
        ? `<a href="${esc(f.official_source.url)}" target="_blank" rel="noopener">${esc(f.official_source.title_ar)}${f.official_source.clause ? ' · ' + esc(f.official_source.clause) : ''}</a>`
        : '—'}</dd>
      <dt>الفئة</dt><dd>${esc(catLabel(f.category))}</dd>
      <dt>تاريخ الرصد</dt><dd>${fmtDate(f.created_at)}</dd>
      <dt>مهمة المعالجة</dt><dd>${f.task_id ? `${esc(f.task_owner)} · ${esc(f.task_due || '')} · ${esc(TASK_STATUS[f.task_status] || f.task_status)}` : '—'}</dd>
    </dl>
    <div>
      <div class="section-label">تحديث الحالة / Update status</div>
      <div class="chip-row">
        ${['open', 'in_review', 'remediated', 'accepted'].map((s) => `<button class="chip ${f.status === s ? 'active' : ''}" onclick="setFindingStatus(${f.id}, '${s}')">${STATUS[s]}</button>`).join('')}
      </div>
    </div>
    <form id="task-form" class="card card-pad" style="display:flex;flex-direction:column;gap:10px">
      <div class="section-label" style="margin:0">إنشاء مهمة معالجة / Create remediation task</div>
      <div class="row">
        <label style="display:flex;flex-direction:column;gap:5px;font-size:12px">المسؤول / Owner
          <input class="form-control" name="owner" required value="${esc(f.task_owner || '')}" placeholder="مثال: مسؤول الالتزام">
        </label>
        <label style="display:flex;flex-direction:column;gap:5px;font-size:12px">تاريخ الاستحقاق / Due date
          <input class="form-control" type="date" name="due_date" value="${esc(f.task_due || tomorrow)}">
        </label>
      </div>
      <input class="form-control" name="notes" placeholder="ملاحظات / Notes" value="">
      <button class="btn primary sm" type="submit">حفظ المهمة / Save task</button>
    </form>
  `);
  $('#task-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/findings/${f.id}/task`, { method: 'POST', body: { owner: fd.get('owner'), due_date: fd.get('due_date'), notes: fd.get('notes') } });
      toast('تم إنشاء مهمة المعالجة / Task created');
      closeDrawer();
      await show($('.nav-item.active').dataset.view);
    } catch (err) { toast(err.message, true); }
  });
}

async function setFindingStatus(id, status) {
  try {
    await api(`/api/findings/${id}`, { method: 'PATCH', body: { status } });
    toast('تم تحديث الحالة / Status updated');
    closeDrawer();
    await show($('.nav-item.active').dataset.view);
  } catch (err) { toast(err.message, true); }
}

// ---------------------------------------------------------------- remediation
async function renderRemediation() {
  state.tasks = await api('/api/tasks');
  const cols = ['pending', 'in_progress', 'done'];
  $('#view-remediation').innerHTML = `
    <div class="filters">
      <span class="muted">${state.tasks.length} مهمة · ${state.tasks.filter((t) => t.status !== 'done').length} مفتوحة · ${state.tasks.filter((t) => t.overdue).length} متأخرة</span>
      <div class="spacer"></div>
      <button class="btn ghost sm" onclick="show('findings')">+ مهمة من مخالفة / Task from a finding</button>
    </div>
    <div class="kanban">
      ${cols.map((c) => {
        const list = state.tasks.filter((t) => (t.status || 'pending') === c);
        return `<div class="col">
          <div class="col-head"><span>${TASK_STATUS[c]}</span><span class="count">${list.length}</span></div>
          ${list.map((t) => `
            <div class="task-card">
              <div class="task-title">${esc(t.title_ar)} <span class="muted" style="font-weight:400">· ${esc(t.title_en)}</span></div>
              <div class="task-meta">
                <span>${esc(t.owner)}</span>
                <span class="${t.overdue ? '' : 'muted'}" style="${t.overdue ? 'color:var(--critical);font-weight:700' : ''}">${t.due_date ? '⏱ ' + esc(t.due_date) : '—'}</span>
              </div>
              ${t.notes ? `<div class="task-notes">${esc(t.notes)}</div>` : ''}
              <div class="task-meta">
                <span class="pill ${t.overdue ? 'overdue' : t.status}">${t.overdue ? 'متأخرة / Overdue' : TASK_STATUS[t.status]}</span>
                <span class="muted">${esc(t.doc_title || '')}</span>
              </div>
              <div class="task-actions">
                ${c !== 'pending' ? `<button class="btn ghost sm" onclick="setTask(${t.id}, 'pending')">↺</button>` : ''}
                ${c !== 'in_progress' && c !== 'done' ? `<button class="btn ghost sm" onclick="setTask(${t.id}, 'in_progress')">بدء / Start</button>` : ''}
                ${c !== 'done' ? `<button class="btn gold sm" onclick="setTask(${t.id}, 'done')">إغلاق / Close</button>` : ''}
                <button class="btn ghost sm" onclick="openFinding(${t.finding_id})">المخالفة</button>
              </div>
            </div>`).join('') || '<div class="empty" style="padding:18px">لا مهام</div>'}
        </div>`;
      }).join('')}
    </div>
  `;
}

async function setTask(id, status) {
  try {
    await api(`/api/tasks/${id}`, { method: 'PATCH', body: { status } });
    toast(status === 'done' ? 'تم إغلاق المهمة وتحويل المخالفة إلى معالجة' : 'تم تحديث المهمة / Task updated');
    await renderRemediation();
    if (state.overview) await refreshOverview();
  } catch (err) { toast(err.message, true); }
}

// ---------------------------------------------------------------- reports
async function renderReports() {
  state.reports = await api('/api/reports');
  state.references = state.references?.length ? state.references : await api('/api/references');
  if (!state.overview) await refreshOverview();
  const today = new Date().toISOString().slice(0, 10);
  const monthAgo = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  $('#view-reports').innerHTML = `
    <div class="card">
      <div class="card-head"><div><h3>إنشاء تقرير تدقيق</h3><div class="sub">Generate an audit report for a period</div></div></div>
      <div class="card-pad">
        <form class="report-form" id="report-form">
          <label>عنوان التقرير / Report title
            <input name="title" required value="تقرير الامتثال الشهري — Monthly Compliance Report">
          </label>
          <label>من / From
            <input type="date" name="from" value="${monthAgo}">
          </label>
          <label>إلى / To
            <input type="date" name="to" value="${today}">
          </label>
          <label class="full">الخلاصة (اختياري) / Executive conclusion (optional)
            <input name="conclusion" placeholder="اكتب خلاصة قصيرة تظهر في التقرير">
          </label>
          <div class="full" style="display:flex;justify-content:flex-end">
            <button class="btn primary" type="submit">توليد التقرير / Generate report</button>
          </div>
        </form>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>التقارير السابقة</h3><div class="sub">Saved audit reports</div></div></div>
      <div class="report-list">
        ${state.reports.length ? state.reports.map((r) => `
          <div class="report-item">
            <div>
              <div class="cell-title">${esc(r.title)}</div>
              <div class="cell-sub">${r.period_from || '—'} → ${r.period_to || '—'} · أُنشئ ${fmtDate(r.created_at)} · #${r.id}</div>
            </div>
            <div style="display:flex;gap:8px">
              <a class="btn ghost sm" href="/api/reports/${r.id}/print" target="_blank" rel="noopener">عرض وطباعة / View</a>
              ${state.overview?.features?.pdf ? `<a class="btn ghost sm" href="/api/reports/${r.id}/pdf" target="_blank" rel="noopener">PDF</a>` : ''}
            </div>
          </div>`).join('') : '<div class="empty">لا توجد تقارير بعد. أنشئ أول تقرير.<br>No reports yet.</div>'}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>المكتبة النظامية</h3><div class="sub">Official Saudi sources cited by the rules · ${state.references.length} documents</div></div></div>
      <div class="report-list">
        ${state.references.map((r) => `
          <div class="report-item">
            <div>
              <div class="cell-title">${esc(r.title_ar)}</div>
              <div class="cell-sub">${esc(r.title_en)} · ${esc(r.regulator)}${r.meta_ar ? ' · ' + esc(r.meta_ar) : ''}</div>
            </div>
            <a class="btn ghost sm" href="${esc(r.url)}" target="_blank" rel="noopener">المصدر الرسمي / Open</a>
          </div>`).join('')}
      </div>
    </div>
  `;
  $('#report-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const res = await api('/api/reports', { method: 'POST', body: Object.fromEntries(fd) });
      toast('تم توليد التقرير / Report generated');
      window.open(res.url, '_blank');
      await renderReports();
    } catch (err) { toast(err.message, true); }
  });
}

// ---------------------------------------------------------------- drawer + modal
function openDrawer(html) {
  $('#drawer-body').innerHTML = html;
  $('#drawer').classList.remove('hidden');
  $('#drawer-backdrop').classList.remove('hidden');
}
function closeDrawer() {
  $('#drawer').classList.add('hidden');
  $('#drawer-backdrop').classList.add('hidden');
}
function openDocModal() {
  state.editingDoc = null;
  const form = $('#doc-form');
  form.reset();
  $('#file-name').textContent = '';
  $('#doc-submit').textContent = 'تحليل وحفظ / Analyze';
  $('#modal-doc').classList.remove('hidden');
  setTimeout(() => form.querySelector('[name=title]')?.focus(), 50);
}

async function editDocument(id) {
  const doc = await api(`/api/documents/${id}`);
  state.editingDoc = id;
  const form = $('#doc-form');
  form.reset();
  form.querySelector('[name=title]').value = doc.title;
  form.querySelector('[name=source_type]').value = doc.source_type;
  form.querySelector('[name=counterparty]').value = doc.counterparty || '';
  form.querySelector('[name=owner]').value = doc.owner || '';
  form.querySelector('[name=text]').value = doc.text;
  $('#file-name').textContent = '';
  $('#doc-submit').textContent = 'حفظ وإعادة الفحص / Save & rescan';
  closeDrawer();
  $('#modal-doc').classList.remove('hidden');
}

async function deleteDocument(id) {
  if (!confirm('حذف المستند وكل مخالفاته ومهامه؟ / Delete the document with its findings and tasks?')) return;
  try {
    await api(`/api/documents/${id}`, { method: 'DELETE' });
    toast('تم حذف المستند / Document deleted');
    closeDrawer();
    await show($('.nav-item.active').dataset.view);
    if (state.overview) await refreshOverview();
  } catch (err) { toast(err.message, true); }
}

// ---------------------------------------------------------------- rules
async function renderRules() {
  if (!state.overview) await refreshOverview();
  const [builtin, custom] = await Promise.all([api('/api/rules'), api('/api/rules/custom')]);
  state.ruleTotal = builtin.rules.length + custom.length;
  const rc = $('#rule-count');
  if (rc) rc.textContent = `Rule engine active · ${state.ruleTotal} rules`;
  $('#view-rules').innerHTML = `
    <div class="filters">
      <span class="muted">${builtin.rules.length} قاعدة مدمجة · ${custom.length} قاعدة مخصصة / ${builtin.rules.length} built-in · ${custom.length} custom</span>
      <div class="spacer"></div>
      <span class="muted">القواعد المخصصة تُطبّل على كل مستند جديد أو مُعدّل.</span>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>قاعدة جديدة</h3><div class="sub">Add a custom rule · a regular expression per line</div></div></div>
      <form class="card-pad" id="rule-form" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label>المعرّف / Rule id<input name="rule_id" required placeholder="CUS-01" pattern="[A-Za-z0-9-]{3,24}"></label>
        <label>الجهة / Regulator<input name="regulator" placeholder="سياسة داخلية / Internal policy"></label>
        <label>الفئة / Category
          <select name="category">${Object.entries(state.categories).map(([k, c]) => `<option value="${k}">${c.ar} · ${c.en}</option>`).join('')}</select>
        </label>
        <label>الخطورة / Severity
          <select name="severity">${['critical', 'high', 'medium', 'low'].map((s) => `<option value="${s}"${s === 'high' ? ' selected' : ''}>${SEV[s]}</option>`).join('')}</select>
        </label>
        <label>العنوان بالعربية / Title (AR)<input name="title_ar" required placeholder="مثال: عقد بدون بند جزاء"></label>
        <label>العنوان بالإنجليزية / Title (EN)<input name="title_en" placeholder="e.g. Contract without a penalty clause"></label>
        <label class="full" style="grid-column:1/-1">نمط المطابقة / Patterns (سطر لكل نمط)
          <textarea name="patterns" rows="3" required placeholder="جزاء|غرامة\npenalty clause"></textarea>
        </label>
        <label style="grid-column:1/-1">التوصية / Recommendation<input name="recommendation_ar" placeholder="أضف بند جزاء واضحاً"></label>
        <div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button class="btn primary sm" type="submit">إضافة القاعدة / Add rule</button></div>
      </form>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>القواعد المخصصة</h3><div class="sub">Custom rules</div></div></div>
      <div class="report-list">
        ${custom.length ? custom.map((r) => `
          <div class="report-item">
            <div>
              <div class="cell-title">${esc(r.title_ar || r.title_en)} <span class="tag">${esc(r.rule_id)}</span></div>
              <div class="cell-sub">${esc(r.title_en || '')} · ${esc(r.category)} · ${esc(SEV[r.severity] || r.severity)} · ${r.patterns.length} نمط</div>
            </div>
            <button class="btn ghost sm" onclick="removeRule('${esc(r.rule_id)}')" style="color:var(--critical)">حذف / Delete</button>
          </div>`).join('') : '<div class="empty">لا توجد قواعد مخصصة بعد.<br>No custom rules yet.</div>'}
      </div>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>القواعد المدمجة</h3><div class="sub">Built-in rules · ${builtin.rules.length}</div></div></div>
      <div class="table-wrap">
        ${builtin.rules.map((r) => `
          <div class="finding-row" style="cursor:default">
            <div class="sev-stripe" style="background:${SEV_COLOR[r.severity]}"></div>
            <div>
              <div class="cell-title">${esc(r.title.ar)}</div>
              <div class="cell-sub">${esc(r.title.en)} · ${esc(r.id)}</div>
            </div>
            <div class="cell-sub hide-sm">${esc(r.regulator || '')}</div>
            <div class="hide-sm"><span class="pill ${r.severity}">${SEV[r.severity].split(' / ')[0]}</span></div>
            <div class="hide-sm"></div>
          </div>`).join('')}
      </div>
    </div>
  `;
  $('#rule-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const patterns = String(fd.get('patterns') || '').split('\n').map((s) => s.trim()).filter(Boolean);
    try {
      await api('/api/rules/custom', { method: 'POST', body: { ...Object.fromEntries(fd), patterns } });
      toast('تمت إضافة القاعدة / Rule added');
      await renderRules();
    } catch (err) { toast(err.message, true); }
  });
}

async function removeRule(id) {
  if (!confirm('حذف القاعدة؟ / Delete this rule?')) return;
  try {
    await api('/api/rules/custom', { method: 'DELETE', body: { rule_id: id } });
    toast('تم حذف القاعدة / Rule deleted');
    await renderRules();
  } catch (err) { toast(err.message, true); }
}

// ---------------------------------------------------------------- settings
async function renderSettings() {
  const s = await api('/api/settings');
  const features = state.overview?.features || {};
  $('#view-settings').innerHTML = `
    <div class="card">
      <div class="card-head"><div><h3>بيانات الشركة</h3><div class="sub">Company profile · used in reports and the header</div></div></div>
      <form class="card-pad" id="settings-form" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
        <label>الاسم بالعربية / Name (AR)<input name="company_name_ar" value="${esc(s.company_name_ar)}"></label>
        <label>الاسم بالإنجليزية / Name (EN)<input name="company_name_en" value="${esc(s.company_name_en)}"></label>
        <label>القطاع / Sector (AR)<input name="sector_ar" value="${esc(s.sector_ar)}"></label>
        <label>القطاع / Sector (EN)<input name="sector_en" value="${esc(s.sector_en)}"></label>
        <label>السجل التجاري / CR<input name="cr" value="${esc(s.cr)}"></label>
        <label>الرقم الضريبي / VAT<input name="vat" value="${esc(s.vat)}"></label>
        <div style="grid-column:1/-1;display:flex;justify-content:flex-end"><button class="btn primary sm" type="submit">حفظ / Save</button></div>
      </form>
    </div>
    <div class="card">
      <div class="card-head"><div><h3>الوصول والتصدير</h3><div class="sub">Access and export</div></div></div>
      <div class="card-pad" style="display:flex;flex-direction:column;gap:10px">
        <div class="row" style="justify-content:space-between">
          <span>كلمة المرور / Password login</span>
          <span class="pill ${features.password ? 'remediated' : 'medium'}">${features.password ? 'مفعّل / On' : 'غير مفعّل / Off'}</span>
        </div>
        <div class="muted">لتشغيلها، شغّل النظام مع المتغير RAQIB_PASSWORD. / Set the RAQIB_PASSWORD env var to require a login.</div>
        <div class="row" style="justify-content:space-between">
          <span>تصدير PDF / PDF export</span>
          <span class="pill ${features.pdf ? 'remediated' : 'medium'}">${features.pdf ? 'متاح / Ready' : 'غير متاح / Not found'}</span>
        </div>
        <div class="muted">يستخدم Microsoft Edge على هذا الجهاز. / Uses Microsoft Edge on this PC.</div>
        ${features.password ? '<div style="display:flex;justify-content:flex-end"><button class="btn ghost sm" onclick="logout()">تسجيل الخروج / Sign out</button></div>' : ''}
      </div>
    </div>
  `;
  $('#settings-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api('/api/settings', { method: 'PATCH', body: Object.fromEntries(fd) });
      toast('تم حفظ الإعدادات / Settings saved');
      await refreshOverview();
      await renderSettings();
    } catch (err) { toast(err.message, true); }
  });
}

async function logout() {
  await api('/api/logout', { method: 'POST' });
  location.href = '/';
}

// ---------------------------------------------------------------- boot
document.addEventListener('DOMContentLoaded', () => {
  $$('.nav-item').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));

  $('#btn-add-doc').addEventListener('click', openDocModal);
  $$('#modal-doc [data-close]').forEach((b) => b.addEventListener('click', () => $('#modal-doc').classList.add('hidden')));
  $('#drawer-close').addEventListener('click', closeDrawer);
  $('#drawer-backdrop').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeDrawer(); $('#modal-doc').classList.add('hidden'); } });

  $('#file-input').addEventListener('change', async (e) => {
    const files = [...(e.target.files || [])];
    if (!files.length) return;

    // Several files: import them all at once.
    if (files.length > 1) {
      $('#file-name').textContent = `استيراد ${files.length} ملفات… / Importing ${files.length} files…`;
      const payload = [];
      for (const f of files) {
        payload.push({ title: f.name.replace(/\.[^.]+$/, ''), text: await f.text(), source_type: 'document' });
      }
      try {
        const res = await api('/api/documents/bulk', { method: 'POST', body: { files: payload } });
        toast(`تم استيراد ${res.imported.length} من ${res.total} ملف / ${res.imported.length} of ${res.total} imported`);
        $('#modal-doc').classList.add('hidden');
        e.target.value = '';
        $('#file-name').textContent = '';
        await show($('.nav-item.active').dataset.view);
      } catch (err) { toast(err.message, true); }
      return;
    }

    const file = files[0];
    $('#file-name').textContent = file.name;
    const text = await file.text();
    $('#doc-form [name=text]').value = text;
    if (!$('#doc-form [name=title]').value) {
      $('#doc-form [name=title]').value = file.name.replace(/\.[^.]+$/, '');
    }
  });

  $('#doc-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#doc-submit');
    btn.disabled = true;
    btn.textContent = 'جارٍ التحليل… / Analyzing…';
    try {
      const fd = new FormData(e.target);
      const editing = state.editingDoc;
      const res = editing
        ? await api(`/api/documents/${editing}`, { method: 'PATCH', body: Object.fromEntries(fd) })
        : await api('/api/documents', { method: 'POST', body: Object.fromEntries(fd) });
      $('#modal-doc').classList.add('hidden');
      e.target.reset();
      state.editingDoc = null;
      $('#file-name').textContent = '';
      toast(`تم التحليل: ${res.findingCount} مخالفة محتملة / ${res.findingCount} findings, risk ${res.riskScore}`);
      if (state.overview) await refreshOverview();
      await show($('.nav-item.active').dataset.view);
    } catch (err) {
      toast(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'تحليل وحفظ / Analyze';
    }
  });

  show('overview');
});

// expose for inline handlers
Object.assign(window, {
  show, openFinding, openDocument, setFindingStatus, setTask, openDocModal, runAiReview,
  editDocument, deleteDocument, removeRule, logout,
});
