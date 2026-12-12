// Starts the local model server (llama.cpp) on this PC.
// The model and the runtime live outside the project, in %LOCALAPPDATA%\raqib-ai.
// Usage: npm run ai
import { spawn } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';

const base = process.env.RAQIB_AI_DIR
  || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'raqib-ai');
const bin = path.join(base, 'bin', 'llama-server.exe');
const file = process.env.RAQIB_AI_FILE || 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf';
const model = path.join(base, 'models', file);
const port = process.env.RAQIB_AI_PORT || '8080';
const ctx = process.env.RAQIB_AI_CTX || '8192';

for (const [label, p] of [['runtime', bin], ['model', model]]) {
  if (!fs.existsSync(p)) {
    console.error(`Missing ${label}: ${p}`);
    console.error(label === 'model'
      ? 'Download the GGUF file into the models folder, then run this again.'
      : 'Unpack the llama.cpp Windows build into the bin folder, then run this again.');
    process.exit(1);
  }
}

console.log(`Starting local model: ${file}`);
console.log(`Endpoint: http://127.0.0.1:${port}   context: ${ctx} tokens`);

const child = spawn(bin, [
  '-m', model,
  '--host', '127.0.0.1',
  '--port', String(port),
  '-c', String(ctx),
  '-t', String(Math.max(2, os.cpus().length - 1)),
  '--no-webui',
], { stdio: 'inherit' });

child.on('exit', (code) => process.exit(code ?? 0));
process.on('SIGINT', () => child.kill('SIGINT'));
