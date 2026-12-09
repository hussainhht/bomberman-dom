import assert from 'node:assert/strict';
import test from 'node:test';

test('dependency check rejects a stale same-version Rel3c installation', async () => {
  // This Node tool has no runtime TypeScript dependency.
  // @ts-expect-error JavaScript build tool intentionally has no declarations.
  const { checkRel3cRevision } = await import('../scripts/check-dependencies.mjs');
  const fixed = 'd67b47759843bae998599505c12cc1b64350e8e0';
  const stale = 'c7ad9e2b90a2a9b727673e2cab2f8cdb0885e5be';
  const metadata = (sha: string) => ({ packages: { 'node_modules/Rel3c': { version: '0.1.0', resolved: `git+ssh://git@github.com/l3acler/Rel3c.git#${sha}` } } });
  const manifest = { dependencies: { Rel3c: `github:l3acler/Rel3c#${fixed}` } };
  assert.doesNotThrow(() => checkRel3cRevision(manifest, metadata(fixed), metadata(fixed)));
  assert.throws(() => checkRel3cRevision(manifest, metadata(fixed), metadata(stale)), /revision mismatch.*npm ci/);
  assert.throws(() => checkRel3cRevision(manifest, metadata(stale), metadata(fixed)), /revision mismatch/);
  assert.throws(() => checkRel3cRevision(manifest, metadata(fixed), {}), /installed unknown/);
});
