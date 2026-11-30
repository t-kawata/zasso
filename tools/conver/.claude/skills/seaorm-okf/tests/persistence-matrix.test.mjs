import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBundle } from '../okf-core/index.mjs';

const SKILL = fileURLToPath(new URL('../', import.meta.url));
const PAGES = join(SKILL, 'okf/pages/seaorm-guide');

const REQUIRED = [
  'shared-persistence-matrix',
  'workspacify-tree-persistence-gate',
  'store-port-boundary',
  'backend-status-required-deferred',
  'connection-injection',
  'connection-lifecycle-ownership',
  'migration-with-injected-connection',
  'transaction-boundary-across-crates',
  'authority-map',
  'cross-store-consistency',
  'non-relational-domain-store',
  'backend-conformance-suite',
  'engine-mismatch-refusal',
  'deferred-backend-feature-gating',
];

const AMENDED = [
  'connection-handling',
  'versioned-entity-first-migrations',
  'transactions',
  'error-handling',
  'testing-matrix',
  'review-gates',
  'query-portability',
];

function read(slug) {
  return readFileSync(join(PAGES, `${slug}.md`), 'utf8');
}

test('the persistence matrix concepts exist', async () => {
  const bundle = await loadBundle(join(SKILL, 'okf'));
  for (const slug of REQUIRED) {
    assert.ok(bundle.byId.has(`pages/seaorm-guide/${slug}`), slug);
  }
});

test('StorePort signatures name no engine or transaction type', () => {
  const text = read('store-port-boundary');
  const block = text.split('Port signature:')[1].match(/```rust\n([\s\S]*?)```/)[1];
  for (const token of ['sea_orm', 'sqlx', 'DatabaseConnection', 'DatabaseTransaction']) {
    assert.equal(block.includes(token), false, token);
  }
});

test('both construction entry points are mandatory', () => {
  const text = read('connection-injection');
  assert.match(text, /Adapter::open/);
  assert.match(text, /Adapter::from_connection/);
  assert.match(text, /same conformance suite/);
});

test('an injected connection is never closed by the adapter', () => {
  const text = read('connection-lifecycle-ownership');
  assert.match(text, /never closes it/);
  assert.match(text, /caller owns the pool/);
});

test('migration verifies version and checksum for injected connections', () => {
  const text = read('migration-with-injected-connection');
  assert.match(text, /schema version/);
  assert.match(text, /migration checksum/);
  assert.match(text, /injected and internally opened connections/);
});

test('authority and cross-store rules are stated', () => {
  assert.match(read('authority-map'), /One fact has one authority/);
  assert.match(read('authority-map'), /no cross-store transaction/i);
  assert.match(read('cross-store-consistency'), /outbox/);
});

test('scope declarations and serverless classification are stated', () => {
  const text = read('non-relational-domain-store');
  assert.match(text, /domain_store/);
  assert.match(text, /operational_store/);
  assert.match(text, /serverless relational database is relational/);
});

test('the gate carries every acceptance row', () => {
  const text = read('workspacify-tree-persistence-gate');
  for (const row of [
    'Five manifest entries',
    'Backend suffix',
    'Policy fields',
    'Backend status',
    'Deferred isolation',
    'StorePort purity',
    'Shared conformance',
    'Authority map',
    'Domain store declaration',
    'Operational store declaration',
    'Design-doc domain engine',
    'Design-doc operational engine',
    'Serverless classification',
    'Non-relational product',
    'Backend independence',
  ]) {
    assert.ok(text.includes(row), row);
  }
  assert.ok(text.includes('-postgres'));
  assert.equal(text.includes('-postgresql'), false);
});

test('the guide concepts carry the persistence revision', () => {
  for (const slug of AMENDED) {
    assert.match(read(slug), /### Persistence revision:/, slug);
  }
});
