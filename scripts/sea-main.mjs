// Entry point for the single-file Windows build (Node SEA).
// It sets the user data folder, loads the UI files from inside the executable
// and then starts the normal server.
import path from 'node:path';
import os from 'node:os';

process.env.RAQIB_DATA ||= path.join(os.homedir(), '.raqib', 'data');
process.env.RAQIB_OPEN ||= '1';

async function main() {
  try {
    const sea = await import('node:sea');
    if (sea.isSea()) {
      globalThis.__RAQIB_ASSETS__ = Object.fromEntries(
        ['index.html', 'styles.css', 'app.js', 'login.html', 'logo.png'].map((name) => [name, sea.getAsset(name)]),
      );
      console.log('Raqib standalone build');
    }
  } catch {
    // not a standalone build
  }
  await import('../src/server.mjs');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
