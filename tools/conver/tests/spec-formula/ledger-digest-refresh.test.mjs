import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { extractFormulas, uniqueFormulas } from '../../.claude/scripts/spec-formula/index.mjs';
import { computeRfcDigest, readFormulaLedger } from '../../.claude/scripts/spec-formula/ledger.mjs';
import { renderLedgerAppendix } from '../../.claude/scripts/spec-formula/author-ledger.mjs';
import { refreshLedgerDigests } from '../../.claude/scripts/spec-formula/refresh-ledger-digests.mjs';
import { sha256Hex } from '../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import {
  computeInputDigest,
  verifySmoothReceipt,
  verifySmoothVerdict,
} from '../../.claude/scripts/sequences-slice/lib/smooth-verdict.mjs';

const OLD_SPEC_DIGEST = 'a'.repeat(64);
const OLD_RFC_DIGEST = 'b'.repeat(64);
const RFC_BODY = '# Design\n\nThe bit width model uses the following symbol.\n';

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function formulaRow(formula) {
  return {
    id: formula.id,
    digest: formula.digest,
    body: formula.body,
    display: formula.display,
    normalized: formula.normalized,
    specLocation: { path: 'spec.md', lineStart: formula.lineStart, lineEnd: formula.lineEnd },
    rfcLocation: { section: 'Design', lineStart: 2, lineEnd: 2 },
    theory: { symbols: [{ symbol: 'M', definition: 'bit width' }], normative: [formula.body.trim()] },
    implementation: {
      class: 'structural',
      location: 'src/format.rs#BIT_WIDTH',
      symbols: ['src/format.rs#BIT_WIDTH'],
      design: 'A named constant carries the bit width.',
      verification: 'tests/format.rs::bit_width_is_eight',
    },
    tests: ['tests/format.rs::bit_width_is_eight'],
  };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function creationFixture() {
  const root = mkdtempSync(join(tmpdir(), 'px534-ledger-'));
  const specText = '# Specification\n\n\\[ M=2^b \\]\n';
  const specPath = join(root, 'spec.md');
  writeFileSync(specPath, specText, 'utf8');
  const formula = uniqueFormulas(extractFormulas(specText))[0];
  const row = formulaRow(formula);
  const rfcText = `${RFC_BODY}\n${renderLedgerAppendix({
    specDigest: OLD_SPEC_DIGEST,
    rfcDigest: OLD_RFC_DIGEST,
    rows: [row],
  })}\n`;
  const rfcPath = join(root, 'RFC.md');
  writeFileSync(rfcPath, rfcText, 'utf8');
  const sidecar = {
    version: 1,
    specDigest: OLD_SPEC_DIGEST,
    rfcDigest: OLD_RFC_DIGEST,
    specPath: 'spec.md',
    rfcPath: 'RFC.md',
    formulas: [row],
  };
  const sidecarPath = join(root, 'RFC-FORMULAS.json');
  writeFileSync(sidecarPath, `${JSON.stringify(sidecar, null, 2)}\n`, 'utf8');
  return { root, specPath, rfcPath, sidecarPath, specText, rfcText, row };
}

test('C007: stale digests refresh only metadata while formula rows stay byte-for-byte equal', () => {
  const fixture = creationFixture();
  try {
    const beforeLedger = readFormulaLedger(fixture.rfcText);
    const beforeSidecar = JSON.parse(readFileSync(fixture.sidecarPath, 'utf8'));
    const result = refreshLedgerDigests({ packageDir: fixture.root, write: true });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    const afterSidecar = JSON.parse(readFileSync(fixture.sidecarPath, 'utf8'));
    assert.equal(afterSidecar.specDigest, sha256Hex(Buffer.from(fixture.specText, 'utf8')));
    assert.equal(afterSidecar.rfcDigest, computeRfcDigest(fixture.rfcText));
    assert.deepEqual(afterSidecar.formulas, beforeSidecar.formulas);
    const afterLedger = readFormulaLedger(readFileSync(fixture.rfcPath, 'utf8'));
    assert.equal(afterLedger.specDigest, afterSidecar.specDigest);
    assert.equal(afterLedger.rfcDigest, afterSidecar.rfcDigest);
    assert.deepEqual(afterLedger.rows, beforeLedger.rows);
    assert.equal(result.written, true);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('C007 error: a formula row/body mismatch refuses refresh with JUDGMENT_REQUIRED and writes nothing', () => {
  const fixture = creationFixture();
  try {
    writeFileSync(fixture.specPath, '# Specification\n\n\\[ M=3^b \\]\n', 'utf8');
    const beforeSidecar = readFileSync(fixture.sidecarPath, 'utf8');
    const beforeRfc = readFileSync(fixture.rfcPath, 'utf8');
    const result = refreshLedgerDigests({ packageDir: fixture.root, write: true });
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.code === 'JUDGMENT_REQUIRED'));
    assert.equal(readFileSync(fixture.sidecarPath, 'utf8'), beforeSidecar);
    assert.equal(readFileSync(fixture.rfcPath, 'utf8'), beforeRfc);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('C007: owner smooth verdict regeneration writes a receipt with no stale findings', () => {
  const root = mkdtempSync(join(tmpdir(), 'px534-smooth-'));
  try {
    const pkgDir = join(root, 'crates', 'alpha');
    mkdirSync(pkgDir, { recursive: true });
    writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), JSON.stringify({
      workspace: { packages: [{ id: 'pkg-alpha', path: 'crates/alpha' }] },
    }));
    writeFileSync(join(root, 'WORKSPACIFY-ALLOCATE-MANIFEST.json'), JSON.stringify({ contract_registry: [] }));
    writeFileSync(join(root, 'ROOT-sequences.json'), JSON.stringify({ sequences: [] }));
    mkdirSync(join(root, 'smooth-sequences'), { recursive: true });
    writeFileSync(join(root, 'smooth-sequences', 'SPEC-COMPLETENESS-WORKLIST.json'), JSON.stringify({ items: [] }));
    const status = {
      verdict: { exitCode: 0, findings: 0, blocked: 0, readings: 0, withheld: 0 },
      formulaCompleteness: { status: 'pass' },
      inputDigest: computeInputDigest(root),
      reportDigest: null,
      generation: 1,
    };
    writeFileSync(join(root, 'smooth-sequences', 'status.json'), JSON.stringify(status));
    const verdict = verifySmoothVerdict({ packageDir: pkgDir, writeReceipt: true });
    assert.equal(verdict.ok, true, JSON.stringify(verdict.findings));
    const findings = verifySmoothReceipt(pkgDir);
    assert.deepEqual(findings, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});


test('C007 error: a ledger RFC location with no matching heading refuses refresh', () => {
  const fixture = creationFixture();
  try {
    const row = { ...fixture.row, rfcLocation: { section: 'Missing section', lineStart: 2, lineEnd: 2 } };
    writeFileSync(fixture.rfcPath, `${RFC_BODY}\n${renderLedgerAppendix({
      specDigest: OLD_SPEC_DIGEST,
      rfcDigest: OLD_RFC_DIGEST,
      rows: [row],
    })}\n`, 'utf8');
    const sidecar = JSON.parse(readFileSync(fixture.sidecarPath, 'utf8'));
    writeFileSync(fixture.sidecarPath, `${JSON.stringify({ ...sidecar, formulas: [row] }, null, 2)}\n`, 'utf8');
    const beforeSidecar = readFileSync(fixture.sidecarPath, 'utf8');
    const beforeRfc = readFileSync(fixture.rfcPath, 'utf8');
    const result = refreshLedgerDigests({ packageDir: fixture.root, write: true });
    assert.equal(result.ok, false);
    assert.ok(result.findings.some((finding) => finding.code === 'JUDGMENT_REQUIRED'));
    assert.equal(readFileSync(fixture.sidecarPath, 'utf8'), beforeSidecar);
    assert.equal(readFileSync(fixture.rfcPath, 'utf8'), beforeRfc);
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('C007: legacy sidecar rows without normalized/display fields refresh metadata only', () => {
  const fixture = creationFixture();
  try {
    const legacyRow = { ...fixture.row };
    delete legacyRow.normalized;
    delete legacyRow.display;
    writeFileSync(fixture.rfcPath, `${RFC_BODY}\n${renderLedgerAppendix({
      specDigest: OLD_SPEC_DIGEST,
      rfcDigest: OLD_RFC_DIGEST,
      rows: [legacyRow],
    })}\n`, 'utf8');
    const sidecar = JSON.parse(readFileSync(fixture.sidecarPath, 'utf8'));
    writeFileSync(fixture.sidecarPath, `${JSON.stringify({ ...sidecar, formulas: [legacyRow] }, null, 2)}\n`, 'utf8');

    const result = refreshLedgerDigests({ packageDir: fixture.root, write: true });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    const afterSidecar = JSON.parse(readFileSync(fixture.sidecarPath, 'utf8'));
    assert.deepEqual(afterSidecar.formulas, [legacyRow]);
    assert.equal(afterSidecar.specDigest, sha256Hex(Buffer.from(fixture.specText, 'utf8')));
  } finally {
    rmSync(fixture.root, { recursive: true, force: true });
  }
});

test('C007: whitespace-formatted formula body refreshes when digest and location still match', () => {
  const root = mkdtempSync(join(tmpdir(), 'px534-ledger-body-'));
  try {
    const oldSpec = '# Specification\n\n\\[ a = b \\]\n';
    const newSpec = '# Specification\n\n\\[\na\n=\nb\n\\]\n';
    const oldFormula = uniqueFormulas(extractFormulas(oldSpec))[0];
    const currentFormula = uniqueFormulas(extractFormulas(newSpec))[0];
    assert.equal(oldFormula.digest, currentFormula.digest);
    assert.notEqual(oldFormula.body, currentFormula.body);
    const row = {
      ...formulaRow(oldFormula),
      digest: currentFormula.digest,
      body: oldFormula.body,
      specLocation: { path: 'spec.md', lineStart: currentFormula.lineStart, lineEnd: currentFormula.lineEnd },
    };
    writeFileSync(join(root, 'spec.md'), newSpec, 'utf8');
    writeFileSync(join(root, 'RFC.md'), `${RFC_BODY}\n${renderLedgerAppendix({
      specDigest: OLD_SPEC_DIGEST,
      rfcDigest: OLD_RFC_DIGEST,
      rows: [row],
    })}\n`, 'utf8');
    writeFileSync(join(root, 'RFC-FORMULAS.json'), `${JSON.stringify({
      version: 1,
      specDigest: OLD_SPEC_DIGEST,
      rfcDigest: OLD_RFC_DIGEST,
      specPath: 'spec.md',
      rfcPath: 'RFC.md',
      formulas: [row],
    }, null, 2)}\n`, 'utf8');

    const result = refreshLedgerDigests({ packageDir: root, write: true });
    assert.equal(result.ok, true, JSON.stringify(result.findings));
    const afterSidecar = JSON.parse(readFileSync(join(root, 'RFC-FORMULAS.json'), 'utf8'));
    assert.deepEqual(afterSidecar.formulas, [row]);
    assert.equal(afterSidecar.specDigest, sha256Hex(Buffer.from(newSpec, 'utf8')));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
