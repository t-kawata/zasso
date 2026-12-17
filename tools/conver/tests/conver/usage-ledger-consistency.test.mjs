// @verifies C006
/**
 * The aggregation and recovery paths share one ledger contract: superseded
 * records convert, provisional proxy identities include their timestamp, and
 * recovered USD prices each model with its own rate table.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  acrossFileIdentity,
  convertSupersededMachines,
  migrateSupersededRecord,
  uncachedInputTokens,
} from '../../.claude/scripts/conver/progress-gif/usage.js';
import { validateUsageCache } from '../../.claude/scripts/conver/progress-gif/usage-cache.js';
import { recoverUsageLedger } from '../../.claude/scripts/conver/progress-gif/usage-recovery.js';

const RELAY_MODEL = 'muse-ember-1.1';
const NATIVE_MODEL = 'deepseek-flash';
const MILLION = 1e6;

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function git(root, args) {
  return execFileSync('git', ['-C', root, '-c', 'user.name=test', '-c', 'user.email=test@example.invalid', ...args], { encoding: 'utf8' });
}

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function ledgerPayload(schema, models, tuples) {
  return {
    schema,
    machines: {
      'host:/config': {
        configDir: '/config',
        models,
        files: {
          'session.jsonl': { size: 1, mtimeMs: 1, ino: null, records: tuples },
        },
      },
    },
  };
}

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function makeRepository(payload) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'usage-ledger-consistency-'));
  git(root, ['init', '--quiet']);
  fs.writeFileSync(path.join(root, 'usage-cache.json'), JSON.stringify(payload, null, 2) + '\n');
  git(root, ['add', 'usage-cache.json']);
  git(root, ['commit', '--quiet', '-m', 'fixture']);
  return root;
}

test('usage.js exports the shared identity and superseded-conversion helpers', () => {
  assert.equal(typeof acrossFileIdentity, 'function');
  assert.equal(typeof convertSupersededMachines, 'function');
  assert.equal(typeof uncachedInputTokens, 'function');
  assert.equal(typeof migrateSupersededRecord, 'function');
});

test('convertSupersededMachines converts relay records and leaves current payloads untouched', () => {
  const legacy = validateUsageCache(ledgerPayload('conver-usage-ledger-v1', [NATIVE_MODEL, RELAY_MODEL], [
    ['msg_relay_1', 0, 1, 100, 40, 7],
  ]));
  const converted = convertSupersededMachines(legacy);
  const record = [...[...converted.values()][0].files.values()][0].records[0];
  assert.equal(record.miss, 60);
  assert.equal(record.hit, 40);
  assert.equal(legacy.machines.get('host:/config').files.get('session.jsonl').records[0].miss, 100);

  const current = validateUsageCache(ledgerPayload('conver-usage-ledger-v2', [RELAY_MODEL], [
    ['msg_relay_1', 0, 0, 100, 40, 7],
  ]));
  assert.strictEqual(convertSupersededMachines(current), current.machines);
});

test('acrossFileIdentity separates provisional ids by timestamp and keeps native ids', () => {
  assert.equal(acrossFileIdentity({ key: 'msg_proxy_1', ms: 1000 }), 'msg_proxy_1\u00001000');
  assert.notEqual(
    acrossFileIdentity({ key: 'msg_proxy_1', ms: 1000 }),
    acrossFileIdentity({ key: 'msg_proxy_1', ms: 2000 }),
  );
  assert.equal(acrossFileIdentity({ key: 'msg_6b1a3a56', ms: 1000 }), 'msg_6b1a3a56');
});

test('recoverUsageLedger converts superseded relay records and leaves native records unchanged', async () => {
  const relayRepo = makeRepository(ledgerPayload('conver-usage-ledger-v1', [NATIVE_MODEL, RELAY_MODEL], [
    ['msg_relay_1', 0, 1, 100, 40, 7],
  ]));
  const nativeRepo = makeRepository(ledgerPayload('conver-usage-ledger-v1', [NATIVE_MODEL], [
    ['msg_native_1', 0, 0, 100, 40, 0],
  ]));
  try {
    const relay = await recoverUsageLedger({ repoRoot: relayRepo, filePath: 'usage-cache.json' });
    assert.equal(relay.records, 1);
    assert.equal(relay.cacheMissInputTokens, 60);
    assert.equal(relay.cacheHitInputTokens, 40);

    const native = await recoverUsageLedger({ repoRoot: nativeRepo, filePath: 'usage-cache.json' });
    assert.equal(native.records, 1);
    assert.equal(native.cacheMissInputTokens, 100);
  } finally {
    fs.rmSync(relayRepo, { recursive: true, force: true });
    fs.rmSync(nativeRepo, { recursive: true, force: true });
  }
});

test('recoverUsageLedger prices each model with its own rate table', async () => {
  const repo = makeRepository(ledgerPayload('conver-usage-ledger-v2', [RELAY_MODEL], [
    ['msg_relay_1', 0, 0, MILLION, 0, 0],
  ]));
  try {
    const result = await recoverUsageLedger({ repoRoot: repo, filePath: 'usage-cache.json' });
    assert.equal(result.records, 1);
    assert.ok(Math.abs(result.days[0].costUsd - 0.07) < 1e-9, `expected $0.07, got ${result.days[0].costUsd}`);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('recoverUsageLedger keeps provisional records with different timestamps separate', async () => {
  const repo = makeRepository(ledgerPayload('conver-usage-ledger-v2', [NATIVE_MODEL], [
    ['msg_proxy_1', 1000, 0, 15, 0, 0],
    ['msg_proxy_1', 2000, 0, 20, 0, 0],
  ]));
  try {
    const result = await recoverUsageLedger({ repoRoot: repo, filePath: 'usage-cache.json' });
    assert.equal(result.records, 2);
    assert.equal(result.cacheMissInputTokens, 35);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
