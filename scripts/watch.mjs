// Folder watcher: sends new text files to a running Raqib server.
//   node scripts/watch.mjs --dir "D:\\Compliance\\Inbox"
//   node scripts/watch.mjs --dir ./inbox --url http://127.0.0.1:4173 --password secret
//
// Already processed files are remembered in .watch-state.json inside the folder.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const dir = path.resolve(opt('dir', '.'));
const url = opt('url', 'http://127.0.0.1:4173').replace(/\/$/, '');
const password = opt('password', process.env.RAQIB_PASSWORD || '');
const interval = Number(opt('interval', '5')) * 1000;
const exts = new Set(['.txt', '.md', '.csv', '.log']);
const stateFile = path.join(dir, '.watch-state.json');

if (!fs.existsSync(dir)) {
  console.error(`Folder not found: ${dir}`);
  process.exit(1);
}

const seen = new Set((() => {
  try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return []; }
})());

let cookie = '';
async function login() {
  if (!password) return;
  const res = await fetch(`${url}/api/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ password }),
  });
  if (!res.ok) throw new Error('Login failed. Check --password.');
  cookie = (res.headers.get('set-cookie') || '').split(';')[0];
}

async function send(file) {
  const text = fs.readFileSync(file, 'utf8');
  if (text.trim().length < 20) return null;
  const res = await fetch(`${url}/api/documents`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: JSON.stringify({
      title: path.basename(file, path.extname(file)),
      text,
      source_type: 'document',
      counterparty: path.basename(dir),
      owner: 'Folder watch',
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

async function tick() {
  const files = fs.readdirSync(dir)
    .filter((f) => exts.has(path.extname(f).toLowerCase()))
    .filter((f) => !seen.has(f));
  for (const name of files) {
    const full = path.join(dir, name);
    try {
      const out = await send(full);
      if (!out) continue;
      seen.add(name);
      fs.writeFileSync(stateFile, JSON.stringify([...seen], null, 2));
      console.log(`[${new Date().toLocaleTimeString('en-GB')}] ${name} → ${out.findingCount} findings, risk ${out.riskScore}`);
    } catch (err) {
      console.error(`${name}: ${err.message}`);
    }
  }
}

console.log(`Watching ${dir} every ${interval / 1000}s → ${url}`);
if (password) await login();
await tick();
setInterval(tick, interval);
