// Builds Raqib.exe: one file, no Node.js install needed on the target PC.
// Uses Node's single executable application support (SEA) and esbuild.
//   npm run build:exe
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const build = path.join(root, 'build');
fs.mkdirSync(build, { recursive: true });

const run = (cmd) => execSync(cmd, { stdio: 'inherit', cwd: root });

console.log('1/5 bundling source');
// Steps 1-5 below; an optional signing step follows when RAQIB_SIGN_CERT is set.
run('npx -y esbuild@0.25.10 scripts/sea-main.mjs --bundle --platform=node --format=cjs --target=node22 --external:node:sea --external:node:sqlite --outfile=build/raqib.cjs');

console.log('2/5 preparing SEA config');
fs.writeFileSync(path.join(build, 'sea-config.json'), JSON.stringify({
  main: 'build/raqib.cjs',
  output: 'build/raqib.blob',
  disableExperimentalSEAWarning: true,
  assets: {
    'index.html': 'public/index.html',
    'styles.css': 'public/styles.css',
    'app.js': 'public/app.js',
    'login.html': 'public/login.html',
    'logo.png': 'public/logo.png',
  },
}, null, 2));

console.log('3/5 building the blob');
run('node --experimental-sea-config build/sea-config.json');

console.log('4/5 copying the Node runtime');
const exe = path.join(build, 'Raqib.exe');
fs.copyFileSync(process.execPath, exe);

console.log('5/5 injecting the app');
run(`npx -y postject@1.0.0-alpha.6 build/Raqib.exe NODE_SEA_BLOB build/raqib.blob --sentinel-fuse NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2`);

// Optional code signing. Set RAQIB_SIGN_CERT (a .pfx file) and RAQIB_SIGN_PASS.
if (process.env.RAQIB_SIGN_CERT) {
  console.log('signing the executable');
  try {
    run(`signtool sign /fd SHA256 /f "${process.env.RAQIB_SIGN_CERT}" /p "${process.env.RAQIB_SIGN_PASS || ''}" /tr http://timestamp.digicert.com /td SHA256 build/Raqib.exe`);
  } catch (err) {
    console.error('Signing failed. Install the Windows SDK, or check the certificate path.');
  }
}

const size = (fs.statSync(exe).size / 1024 / 1024).toFixed(0);
console.log(`\nDone: ${exe} (${size} MB)`);
