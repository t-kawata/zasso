'use strict';

/**
 * Owner metadata preflight: chain guard, formula digest refresh, smooth owner
 * regeneration and receipt freezing, in one deterministic order.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { refreshOwnerMetadata } = require('../../.claude/scripts/tickets/lib/owner-metadata-refresh.js');

function freshTarget(prefix) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `${prefix}-`));
  const target = path.join(root, 'crates/alpha');
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, 'RFC-FORMULAS.json'), '{}\n');
  return { root, target };
}

test('a broken declared chain stops before touching any target', async () => {
  const { root, target } = freshTarget('owner-chain-broken');
  const calls = [];
  try {
    const result = await refreshOwnerMetadata({
      workspaceRoot: root,
      targets: [target],
      services: {
        verifyChain: () => {
          calls.push('verifyChain');
          return {
            declared: true,
            ok: false,
            links: [{ link: 'spec->artifact', ok: false, code: 'ARTIFACT_SPEC_MISMATCH' }],
          };
        },
        refreshLedgerDigests: () => {
          calls.push('refreshLedgerDigests');
          return { ok: true, changed: false };
        },
        verifySmoothReceipt: () => {
          calls.push('verifySmoothReceipt');
          return [];
        },
        runSmoothOwner: () => {
          calls.push('runSmoothOwner');
          return { ok: true };
        },
        writeSmoothVerdict: () => {
          calls.push('writeSmoothVerdict');
          return { ok: true, findings: [] };
        },
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'SMOOTH_CHAIN_BROKEN');
    assert.deepEqual(calls, ['verifyChain']);
    assert.ok(result.findings.some((finding) => /ARTIFACT_SPEC_MISMATCH/.test(String(finding))));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('formula digest refresh precedes smooth owner regeneration and receipt freezing', async () => {
  const { root, target } = freshTarget('owner-order');
  const calls = [];
  let smoothRan = false;
  let verdictAttempts = 0;
  try {
    const result = await refreshOwnerMetadata({
      workspaceRoot: root,
      targets: [target],
      services: {
        verifyChain: () => ({ declared: true, ok: true, links: [] }),
        refreshLedgerDigests: (input) => {
          calls.push(input.write ? 'refresh-write' : 'refresh-dry');
          return { ok: true, changed: true, written: input.write === true };
        },
        verifySmoothReceipt: () => {
          calls.push('verify-receipt');
          return smoothRan ? [] : [{ code: 'STALE_SMOOTH_VERDICT' }];
        },
        runSmoothOwner: () => {
          calls.push('run-smooth');
          smoothRan = true;
          return { ok: true };
        },
        writeSmoothVerdict: () => {
          calls.push(verdictAttempts === 0 ? 'write-verdict-stale' : 'write-verdict');
          verdictAttempts += 1;
          if (verdictAttempts === 1) return { ok: false, findings: [{ code: 'STALE_SMOOTH_VERDICT' }] };
          return { ok: true, findings: [] };
        },
      },
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.deepEqual(calls.slice(0, 2), ['refresh-dry', 'refresh-write']);
    assert.ok(calls.indexOf('refresh-write') < calls.indexOf('run-smooth'));
    assert.ok(calls.indexOf('run-smooth') < calls.indexOf('write-verdict'));
    assert.deepEqual(result.report.formulaRefreshed, [target]);
    assert.equal(result.report.smoothRun, true);
    assert.equal(result.report.receiptWritten, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a formula judgment refusal is reported per package and prevents smooth mutation', async () => {
  const { root, target } = freshTarget('owner-judgment');
  const calls = [];
  try {
    const result = await refreshOwnerMetadata({
      workspaceRoot: root,
      targets: [target],
      services: {
        verifyChain: () => ({ declared: true, ok: true, links: [] }),
        refreshLedgerDigests: () => {
          calls.push('refresh');
          return { ok: false, changed: false, findings: [{ code: 'JUDGMENT_REQUIRED', message: 'body differs' }] };
        },
        verifySmoothReceipt: () => {
          calls.push('verify-receipt');
          return [];
        },
        runSmoothOwner: () => {
          calls.push('run-smooth');
          return { ok: true };
        },
        writeSmoothVerdict: () => {
          calls.push('write-verdict');
          return { ok: true, findings: [] };
        },
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.failures.length, 1);
    assert.equal(result.failures[0].directory, target);
    assert.equal(result.failures[0].code, 'JUDGMENT_REQUIRED');
    assert.equal(calls.includes('run-smooth'), false);
    assert.equal(calls.filter((entry) => entry === 'write-verdict').length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a smooth owner refusal returns the named owner failure without writing a receipt', async () => {
  const { root, target } = freshTarget('owner-smooth-fail');
  const calls = [];
  try {
    const result = await refreshOwnerMetadata({
      workspaceRoot: root,
      targets: [target],
      services: {
        verifyChain: () => ({ declared: true, ok: true, links: [] }),
        refreshLedgerDigests: () => ({ ok: true, changed: false }),
        verifySmoothReceipt: () => [{ code: 'STALE_SMOOTH_VERDICT' }],
        runSmoothOwner: () => {
          calls.push('run-smooth');
          return { ok: false, findings: ['SILENT_CHANGE_DETECTED: spec->artifact:ARTIFACT_SPEC_MISMATCH'] };
        },
        writeSmoothVerdict: () => {
          calls.push('write-verdict');
          return { ok: false, findings: [{ code: 'STALE_SMOOTH_VERDICT' }] };
        },
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'SMOOTH_OWNER_FAILED');
    assert.equal(calls.filter((entry) => entry === 'write-verdict').length, 1);
    assert.ok(result.findings.some((finding) => /ARTIFACT_SPEC_MISMATCH/.test(String(finding))));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('a stale receipt with current status freezes the receipt without rerunning the smooth owner', async () => {
  const { root, target } = freshTarget('owner-receipt-only');
  const calls = [];
  let receiptFresh = false;
  try {
    const result = await refreshOwnerMetadata({
      workspaceRoot: root,
      targets: [target],
      services: {
        verifyChain: () => ({ declared: true, ok: true, links: [] }),
        refreshLedgerDigests: () => ({ ok: true, changed: false }),
        verifySmoothReceipt: () => {
          calls.push('verify-receipt');
          return receiptFresh ? [] : [{ code: 'STALE_SMOOTH_VERDICT' }];
        },
        runSmoothOwner: () => {
          calls.push('run-smooth');
          return { ok: true };
        },
        writeSmoothVerdict: () => {
          calls.push('write-verdict');
          receiptFresh = true;
          return { ok: true, findings: [] };
        },
      },
    });
    assert.equal(result.ok, true, JSON.stringify(result));
    assert.equal(calls.includes('run-smooth'), false);
    assert.ok(calls.includes('write-verdict'));
    assert.equal(result.report.smoothRun, false);
    assert.equal(result.report.receiptWritten, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
