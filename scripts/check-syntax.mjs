// Cross-platform syntax check for every application and test JavaScript file.
// Uses Node's built-in --check; no additional dependency is required.
import { readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = [];

function collect(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) collect(full);
    else if (extname(entry.name) === '.js') files.push(full);
  }
}

collect(join(root, 'js'));
collect(join(root, 'tests'));

let failed = 0;
for (const file of files) {
  const result = spawnSync(process.execPath, ['--check', file], { stdio: 'inherit' });
  if (result.status !== 0) failed++;
}
console.log(`Syntax check: ${files.length} files, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
