import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Rel3c publishes the same package version across Git revisions. Comparing only
// package.json.version lets an old recorder silently survive a branch switch.
export function checkRel3cRevision(manifest, lock, installed) {
  const expected = manifest.dependencies.Rel3c.match(/#([a-f0-9]{40})$/)?.[1];
  const revision = data => data?.packages?.['node_modules/Rel3c']?.resolved?.split('#').at(-1);
  if (!expected || revision(lock) !== expected || revision(installed) !== expected) {
    throw new Error(`Rel3c revision mismatch: expected ${expected ?? 'an exact Git SHA'}, installed ${revision(installed) ?? 'unknown'}. Run npm ci before building or profiling; package version 0.1.0 alone does not identify the recorder.`);
  }
}

export async function checkDependencies(root = fileURLToPath(new URL('../', import.meta.url))) {
  const json = async path => JSON.parse(await readFile(resolve(root, path), 'utf8'));
  try {
    checkRel3cRevision(await json('package.json'), await json('package-lock.json'), await json('node_modules/.package-lock.json'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Dependency installation metadata missing. Run npm ci before building or profiling.');
    throw error;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await checkDependencies(); console.log('Rel3c installed revision matches the exact project pin.'); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
