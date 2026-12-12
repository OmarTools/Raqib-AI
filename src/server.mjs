// Raqib – HTTP server. Static UI + JSON API. No dependencies.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  db, addDocument, listDocuments, getDocument, listFindings, getFinding, updateFindingStatus,
  createTask, listTasks, updateTask, overview, saveReport, listReports, getReport, seedIfEmpty,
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

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const p = url.pathname;
  const method = req.method;

  try {
    if (!p.startsWith('/api/')) return serveStatic(req, res, p);

    if (p === '/api/health' && method === 'GET') {
      return send(res, 200, { status: 'ok', version: '1.0.0', standalone: !!globalThis.__RAQIB_ASSETS__ });
    }
    if (p === '/api/overview' && method === 'GET') {
      return send(res, 200, { ...overview(), categories: CATEGORIES });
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
    if (docMatch && method === 'GET') {
      const doc = getDocument(Number(docMatch[1]));
      if (!doc) return send(res, 404, { error: 'Document not found' });
      return send(res, 200, { ...doc, findings: doc.findings.map(withSource) });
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
