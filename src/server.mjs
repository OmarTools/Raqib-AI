// Raqib – HTTP server. Static UI + JSON API. No dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, execFileSync } from 'node:child_process';
import { createHmac, randomBytes } from 'node:crypto';
import os from 'node:os';
import {
  db, addDocument, addDocumentsBulk, updateDocument, deleteDocument,
  listDocuments, getDocument, listFindings, getFinding, updateFindingStatus,
  createTask, listTasks, updateTask, overview, saveReport, listReports, getReport, seedIfEmpty,
  getSettings, saveSettings, listCustomRules, createCustomRule, deleteCustomRule,
} from './db.mjs';
import { CATEGORIES, RULES, scoreFindings } from './rules.mjs';
import { renderReportHtml } from './report.mjs';
import { REFERENCES, sourceForRule } from './references.mjs';
import { aiStatus, runAiReview, aiConfig } from './ai-store.mjs';

// Every finding carries the official source document for its rule.
const withSource = (f) => ({ ...f, official_source: sourceForRule(f.rule_id) });

// In the single-file build import.meta.url is not available, so fall back to cwd.
const __dirname = (() => {
  try { return path.dirname(fileURLToPath(import.meta.url)); } catch { return process.cwd(); }
})();
const PUBLIC = path.join(__dirname, '..', 'public');
const PORT = Number(process.env.PORT || 4173);
const HOST = '127.0.0.1';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function send(res, status, data, headers = {}) {
  const body = typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 2_000_000) { reject(new Error('Body too large (2 MB limit)')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new Error('Invalid JSON body')); }
    });
    req.on('error', reject);
  });
}

function serveStatic(req, res, urlPath) {
  const rel = urlPath === '/' ? '/index.html' : urlPath;
  const name = path.normalize(rel).replace(/^([/\\])+/, '');
  // Single-file build: the UI files are inside the executable.
  const embedded = globalThis.__RAQIB_ASSETS__;
  if (embedded && embedded[name] !== undefined) {
    res.writeHead(200, { 'Content-Type': MIME[path.extname(name)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    return res.end(Buffer.from(embedded[name]));
  }
  const filePath = path.join(PUBLIC, name);
  if (!filePath.startsWith(PUBLIC)) return send(res, 403, { error: 'Forbidden' });
  fs.readFile(filePath, (err, data) => {
    if (err) return send(res, 404, 'Not found', { 'Content-Type': 'text/plain; charset=utf-8' });
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

// ---------------------------------------------------------------- access
// Set RAQIB_PASSWORD to require a login. Without it the app is open on localhost.
const PASSWORD = process.env.RAQIB_PASSWORD || '';
const SESSION = PASSWORD ? createHmac('sha256', 'raqib-session').update(PASSWORD).digest('hex') : '';
const PDF_KEY = randomBytes(16).toString('hex');

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

function isAuthed(req, url) {
  if (!PASSWORD) return true;
  if (parseCookies(req).raqib_session === SESSION) return true;
  return url.searchParams.get('k') === PDF_KEY;
}

function serveLogin(res, status = 200, message = '') {
  const page = globalThis.__RAQIB_ASSETS__?.['login.html'];
  let html = page ? Buffer.from(page).toString('utf8') : null;
  if (html === null) {
    try { html = fs.readFileSync(path.join(PUBLIC, 'login.html'), 'utf8'); } catch { html = '<h1>Login required</h1>'; }
  }
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(html.replace('<!--message-->', message));
}

// Print a report to PDF with the Edge browser that ships with Windows.
function findEdge() {
  const roots = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'Microsoft')];
  for (const root of roots.filter(Boolean)) {
    for (const sub of ['Microsoft/Edge/Application/msedge.exe', 'Edge/Application/msedge.exe']) {
      const candidate = path.join(root, sub);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  const method = req.method;

  try {
    const isApi = p.startsWith('/api/');
    // The login page shows the logo, so that one image stays open.
    const alwaysOpen = p === '/api/health' || p === '/api/login' || p === '/logo.png';

    if (!alwaysOpen && !isAuthed(req, url)) {
      if (isApi) return send(res, 401, { error: 'Login required' });
      return serveLogin(res);
    }

    if (p === '/api/login' && method === 'POST') {
      const body = await readBody(req);
      if (!PASSWORD) return send(res, 200, { ok: true, passwordRequired: false });
      if (String(body.password || '') !== PASSWORD) return send(res, 401, { error: 'Wrong password' });
      res.setHeader('Set-Cookie', `raqib_session=${SESSION}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800`);
      return send(res, 200, { ok: true });
    }
    if (p === '/api/logout' && method === 'POST') {
      res.setHeader('Set-Cookie', 'raqib_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
      return send(res, 200, { ok: true });
    }

    if (!isApi) return serveStatic(req, res, p);

    if (p === '/api/health' && method === 'GET') {
      return send(res, 200, { status: 'ok', version: '1.2.0', standalone: !!globalThis.__RAQIB_ASSETS__ });
    }
    if (p === '/api/overview' && method === 'GET') {
      return send(res, 200, { ...overview(), categories: CATEGORIES, features: { password: !!PASSWORD, pdf: !!findEdge() } });
    }
    if (p === '/api/settings') {
      if (method === 'GET') return send(res, 200, getSettings());
      if (method === 'PATCH') return send(res, 200, saveSettings(await readBody(req)));
    }
    if (p === '/api/rules/custom') {
      if (method === 'GET') return send(res, 200, listCustomRules());
      if (method === 'POST') return send(res, 201, createCustomRule(await readBody(req)));
      if (method === 'DELETE') {
        const body = await readBody(req);
        return send(res, 200, { ok: deleteCustomRule(String(body.rule_id || '')) });
      }
    }
    if (p === '/api/documents/bulk' && method === 'POST') {
      const body = await readBody(req);
      const files = Array.isArray(body.files) ? body.files : [];
      if (!files.length) return send(res, 400, { error: 'No files in the request' });
      return send(res, 201, { imported: addDocumentsBulk(files), total: files.length });
    }
    if (p === '/api/rules' && method === 'GET') {
      return send(res, 200, { categories: CATEGORIES, rules: RULES.map((r) => ({ id: r.id, category: r.category, regulator: r.regulator, severity: r.severity, title: r.title })) });
    }
    if (p === '/api/ai/status' && method === 'GET') {
      const status = await aiStatus();
      return send(res, 200, { ...status, config: aiConfig() });
    }
    if (p === '/api/references' && method === 'GET') {
      return send(res, 200, REFERENCES);
    }
    const aiReview = p.match(/^\/api\/documents\/(\d+)\/ai-review$/);
    if (aiReview && method === 'POST') {
      const doc = getDocument(Number(aiReview[1]));
      if (!doc) return send(res, 404, { error: 'Document not found' });
      const status = await aiStatus();
      if (!status.up) {
        return send(res, 503, { error: 'Local model is not running', hint: 'Start llama-server, then try again.', url: status.url });
      }
      const out = await runAiReview(db, doc);
      return send(res, 200, {
        added: out.added,
        agreed: out.agreed,
        kept: out.kept,
        stats: out.stats,
        document: { ...getDocument(doc.id), findings: getDocument(doc.id).findings.map(withSource) },
      });
    }
    if (p === '/api/documents') {
      if (method === 'GET') return send(res, 200, listDocuments());
      if (method === 'POST') {
        const body = await readBody(req);
        const title = String(body.title || '').trim();
        const text = String(body.text || '').trim();
        if (!title) return send(res, 400, { error: 'Title is required' });
        if (text.length < 20) return send(res, 400, { error: 'Document text is too short (minimum 20 characters)' });
        const result = addDocument({
          title,
          text,
          source_type: body.source_type || 'document',
          counterparty: body.counterparty || '',
          owner: body.owner || '',
        });
        return send(res, 201, { ...result, document: getDocument(result.id) });
      }
    }
    const docMatch = p.match(/^\/api\/documents\/(\d+)$/);
    if (docMatch) {
      const id = Number(docMatch[1]);
      if (method === 'GET') {
        const doc = getDocument(id);
        if (!doc) return send(res, 404, { error: 'Document not found' });
        return send(res, 200, { ...doc, findings: doc.findings.map(withSource) });
      }
      if (method === 'PATCH') {
        const out = updateDocument(id, await readBody(req));
        return out ? send(res, 200, { ...out, document: getDocument(id) }) : send(res, 404, { error: 'Document not found' });
      }
      if (method === 'DELETE') {
        return deleteDocument(id) ? send(res, 200, { ok: true }) : send(res, 404, { error: 'Document not found' });
      }
    }

    if (p === '/api/findings' && method === 'GET') {
      const filters = Object.fromEntries(url.searchParams.entries());
      return send(res, 200, listFindings(filters).map(withSource));
    }
    const findingMatch = p.match(/^\/api\/findings\/(\d+)$/);
    if (findingMatch) {
      const id = Number(findingMatch[1]);
      if (method === 'GET') {
        const f = getFinding(id);
        return f ? send(res, 200, withSource(f)) : send(res, 404, { error: 'Finding not found' });
      }
      if (method === 'PATCH') {
        const body = await readBody(req);
        return send(res, 200, updateFindingStatus(id, body.status));
      }
    }
    const taskFromFinding = p.match(/^\/api\/findings\/(\d+)\/task$/);
    if (taskFromFinding && method === 'POST') {
      const body = await readBody(req);
      const finding = getFinding(Number(taskFromFinding[1]));
      if (!finding) return send(res, 404, { error: 'Finding not found' });
      if (!body.owner || !String(body.owner).trim()) return send(res, 400, { error: 'Owner is required' });
      const task = createTask({
        finding_id: finding.id,
        owner: String(body.owner).trim(),
        due_date: body.due_date || null,
        notes: body.notes || '',
      });
      return send(res, 201, task);
    }

    if (p === '/api/tasks') {
      if (method === 'GET') {
        const today = new Date().toISOString().slice(0, 10);
        const tasks = listTasks().map((t) => ({ ...t, overdue: t.status !== 'done' && !!t.due_date && t.due_date < today }));
        return send(res, 200, tasks);
      }
    }
    const taskMatch = p.match(/^\/api\/tasks\/(\d+)$/);
    if (taskMatch && method === 'PATCH') {
      const body = await readBody(req);
      const task = updateTask(Number(taskMatch[1]), body);
      return task ? send(res, 200, task) : send(res, 404, { error: 'Task not found' });
    }

    if (p === '/api/reports') {
      if (method === 'GET') return send(res, 200, listReports());
      if (method === 'POST') {
        const body = await readBody(req);
        const id = saveReport({
          title: String(body.title || 'Audit Report').trim(),
          from: body.from || null,
          to: body.to || null,
          conclusion: body.conclusion || '',
        });
        return send(res, 201, { id, url: `/api/reports/${id}/print` });
      }
    }
    const pdfMatch = p.match(/^\/api\/reports\/(\d+)\/pdf$/);
    if (pdfMatch && method === 'GET') {
      const id = Number(pdfMatch[1]);
      if (!getReport(id)) return send(res, 404, { error: 'Report not found' });
      const edge = findEdge();
      if (!edge) return send(res, 501, { error: 'Microsoft Edge was not found on this PC. Use the print dialog instead.' });
      const target = `http://${HOST}:${server.address().port}/api/reports/${id}/print?k=${PDF_KEY}`;
      const stamp = Date.now();
      const outPath = path.join(os.tmpdir(), `raqib-report-${id}-${stamp}.pdf`);
      const profile = path.join(os.tmpdir(), `raqib-edge-${stamp}`);
      // Edge writes the file but does not exit on its own, so wait for the file
      // to appear and then stop the browser.
      const child = spawn(edge, [
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--disable-sync', '--no-pdf-header-footer',
        `--user-data-dir=${profile}`, `--print-to-pdf=${outPath}`, target,
      ], { stdio: 'ignore', windowsHide: true });

      const settle = (ms) => new Promise((r) => setTimeout(r, ms));
      let lastSize = -1;
      let stable = 0;
      try {
        for (let i = 0; i < 120; i += 1) {
          await settle(250);
          let size = 0;
          try { size = fs.statSync(outPath).size; } catch { size = 0; }
          if (size > 1000) {
            stable = size === lastSize ? stable + 1 : 0;
            lastSize = size;
            if (stable >= 3) break;
          }
        }
        if (!lastSize || lastSize < 1000) {
          return send(res, 500, { error: 'PDF export timed out. Use the print dialog instead.' });
        }
        const pdf = fs.readFileSync(outPath);
        res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="raqib-report-${id}.pdf"` });
        return res.end(pdf);
      } catch (err) {
        return send(res, 500, { error: `PDF export failed: ${err.message}` });
      } finally {
        try { child.kill(); } catch { /* already gone */ }
        fs.promises.unlink(outPath).catch(() => {});
        fs.promises.rm(profile, { recursive: true, force: true }).catch(() => {});
      }
    }
    const printMatch = p.match(/^\/api\/reports\/(\d+)\/print$/);
    if (printMatch && method === 'GET') {
      const report = getReport(Number(printMatch[1]));
      if (!report) return send(res, 404, 'Report not found', { 'Content-Type': 'text/plain; charset=utf-8' });
      const html = renderReportHtml(report, overview(), CATEGORIES);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      return res.end(html);
    }
    const reportMatch = p.match(/^\/api\/reports\/(\d+)$/);
    if (reportMatch && method === 'GET') {
      const report = getReport(Number(reportMatch[1]));
      return report ? send(res, 200, report) : send(res, 404, { error: 'Report not found' });
    }
    const scoreMatch = p.match(/^\/api\/score$/);
    if (scoreMatch && method === 'POST') {
      const body = await readBody(req);
      const findings = listFindings({ status: 'all' });
      return send(res, 200, { score: scoreFindings(findings) });
    }

    return send(res, 404, { error: 'Unknown endpoint' });
  } catch (err) {
    console.error(err);
    if (res.headersSent) return res.end();
    return send(res, 500, { error: err.message || 'Server error' });
  }
});

seedIfEmpty();

// If the usual port is busy, move to the next free one.
function listen(port, attempt = 0) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && attempt < 10) return listen(port + 1, attempt + 1);
    console.error(err.message);
    process.exit(1);
  });
  server.listen(port, HOST, () => {
    const url = `http://${HOST}:${port}`;
    console.log(`Raqib running at ${url}`);
    if (process.env.RAQIB_OPEN === '1') {
      spawn('cmd', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
    }
  });
}

listen(PORT);
