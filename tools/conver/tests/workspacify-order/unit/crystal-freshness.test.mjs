// PX-537 C004 — crystal freshness compares semantic input identity, not mtimes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  computeCrystalInputDigests,
  computeLegacyEvidenceDigest,
  computeSemanticBoundaryDigest,
  readCrystalFreshness,
} from '../../../.claude/scripts/workspacify-order/lib/crystal-freshness.mjs';

const COMPLETED_AT = '2026-12-25T20:59:59.428Z';
const LATER = new Date(Date.parse(COMPLETED_AT) + 60_000);

// [::TICKET::] PX-537 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-537 --for-spec --no-implementation-order`.
function fixture(t) {
  const directory = mkdtempSync(join(tmpdir(), 'px537-fresh-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  mkdirSync(join(directory, 'src'), { recursive: true });
  const ticketsPath = join(directory, 'Tickets.json');
  writeFileSync(ticketsPath, JSON.stringify({ phases: [{ id: -1, tickets: [{ id: 1, status: 'reviewed' }] }] }));
  writeFileSync(join(directory, '.conver-boundary.json'), JSON.stringify({
    version: 1,
    packageId: 'pkg-a',
    ticketSetDigest: computeCrystalInputDigests({
      packageDirectory: directory,
      ticketsPath,
      status: null,
    }).tickets,
    consolidate: { status: 'COMPLETE', startedAt: '2026-12-25T20:00:00Z', finishedAt: '2026-12-25T20:00:01Z' },
    find: { status: 'COMPLETE', startedAt: '2026-12-25T20:00:02Z', finishedAt: '2026-12-25T20:00:03Z' },
  }));
  writeFileSync(join(directory, 'README.md'), '# Package\n');
  writeFileSync(join(directory, 'RFC.md'), '# RFC\n');
  writeFileSync(join(directory, 'RFC-GRAPH.json'), '{}\n');
  writeFileSync(join(directory, 'RFC-Dirs-Tree.json'), '{}\n');
  return { directory, ticketsPath };
}

test('C004 mtime-only changes keep a status with input_digests fresh', (t) => {
  const { directory, ticketsPath } = fixture(t);
  const status = { steps: { '3': 'done' }, completed_at: COMPLETED_AT, runs: 7 };
  const digests = computeCrystalInputDigests({ packageDirectory: directory, ticketsPath, status });
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({ ...status, input_digests: digests }));
  for (const name of ['Tickets.json', '.conver-boundary.json', 'RFC.md', 'RFC-GRAPH.json', 'RFC-Dirs-Tree.json']) {
    utimesSync(join(directory, name), LATER, LATER);
  }
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
  assert.equal(readCrystalFreshness(directory, ticketsPath).reason, 'content-digest');
});

test('C004 content changes invalidate a status with input_digests', (t) => {
  const { directory, ticketsPath } = fixture(t);
  const status = { steps: { '3': 'done' }, completed_at: COMPLETED_AT, runs: 7 };
  const digests = computeCrystalInputDigests({ packageDirectory: directory, ticketsPath, status });
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({ ...status, input_digests: digests }));
  for (const [name, next] of [
    ['Tickets.json', JSON.stringify({ phases: [{ id: -1, tickets: [{ id: 1, status: 'todo' }] }] })],
    ['RFC.md', '# RFC changed\n'],
    ['RFC-GRAPH.json', '{"changed":true}\n'],
    ['RFC-Dirs-Tree.json', '{"changed":true}\n'],
  ]) {
    const file = join(directory, name);
    const original = readFileSync(file, 'utf8');
    writeFileSync(file, next);
    assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, false, `${name} content change is stale`);
    writeFileSync(file, original);
  }
});

test('C004 forced boundary timestamp-only change stays semantically fresh', (t) => {
  const { directory, ticketsPath } = fixture(t);
  const status = { steps: { '3': 'done' }, completed_at: COMPLETED_AT, runs: 7 };
  const before = computeSemanticBoundaryDigest(
    JSON.parse(readFileSync(join(directory, '.conver-boundary.json'), 'utf8')),
    JSON.parse(readFileSync(ticketsPath, 'utf8')),
  );
  const boundary = JSON.parse(readFileSync(join(directory, '.conver-boundary.json'), 'utf8'));
  boundary.consolidate.startedAt = '2026-12-26T00:00:00Z';
  boundary.consolidate.finishedAt = '2026-12-26T00:00:01Z';
  const after = computeSemanticBoundaryDigest(boundary, JSON.parse(readFileSync(ticketsPath, 'utf8')));
  assert.equal(after, before);
  writeFileSync(join(directory, '.conver-boundary.json'), JSON.stringify(boundary));
  const digests = computeCrystalInputDigests({ packageDirectory: directory, ticketsPath, status });
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({ ...status, input_digests: digests }));
  utimesSync(join(directory, '.conver-boundary.json'), LATER, LATER);
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
});

test('C004 legacy status uses stage receipts (raw hex) then mtime fallback', (t) => {
  const { directory, ticketsPath } = fixture(t);
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({
    steps: { '3': 'done' },
    completed_at: COMPLETED_AT,
    runs: 7,
  }));
  const rawDigestOf = (name) => createHash('sha256').update(readFileSync(join(directory, name))).digest('hex');
  const rfcDigest = rawDigestOf('RFC.md');
  const graphDigest = rawDigestOf('RFC-GRAPH.json');
  const dirsDigest = rawDigestOf('RFC-Dirs-Tree.json');
  writeFileSync(join(directory, 'RFC-GRAPHIFY-Status.json'), JSON.stringify({
    receipt: { sourceDigest: rfcDigest, outputDigest: graphDigest },
  }));
  writeFileSync(join(directory, 'RFC-BOUNDIFY-Status.json'), JSON.stringify({
    receipt: {
      sourceDigest: rfcDigest,
      inputDigests: { graph: graphDigest },
      outputDigest: dirsDigest,
    },
  }));
  utimesSync(join(directory, 'RFC.md'), LATER, LATER);
  const result = readCrystalFreshness(directory, ticketsPath);
  assert.equal(result.fresh, true);
  assert.equal(result.reason, 'legacy-proof');
  writeFileSync(join(directory, 'RFC.md'), '# RFC changed\n');
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, false);
});

test('C004 legacy status evidence digest proves content identity beyond mtimes', (t) => {
  const { directory, ticketsPath } = fixture(t);
  const evidenceDigest = computeLegacyEvidenceDigest({
    packageDirectory: directory,
    rfcPath: join(directory, 'RFC.md'),
    graphPath: join(directory, 'RFC-GRAPH.json'),
  });
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({
    steps: { '3': 'done' },
    completed_at: COMPLETED_AT,
    runs: 7,
    grill: { evidence: { digest: evidenceDigest } },
  }));
  utimesSync(join(directory, 'RFC.md'), LATER, LATER);
  const earlier = new Date(Date.parse(COMPLETED_AT) - 60_000);
  utimesSync(join(directory, 'RFC-Dirs-Tree.json'), earlier, earlier);
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
  writeFileSync(join(directory, 'RFC.md'), '# RFC changed\n');
  utimesSync(join(directory, 'RFC.md'), LATER, LATER);
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, false);
});

test('C004 legacy stale receipt falls back to mtime when the input predates completion', (t) => {
  const { directory, ticketsPath } = fixture(t);
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({
    steps: { '3': 'done' },
    completed_at: COMPLETED_AT,
    runs: 7,
  }));
  const rawDigestOf = (name) => createHash('sha256').update(readFileSync(join(directory, name))).digest('hex');
  writeFileSync(join(directory, 'RFC-GRAPHIFY-Status.json'), JSON.stringify({
    receipt: { sourceDigest: 'old-rfc-digest', outputDigest: 'old-graph-digest' },
  }));
  writeFileSync(join(directory, 'RFC-BOUNDIFY-Status.json'), JSON.stringify({
    receipt: { sourceDigest: 'old-rfc-digest', inputDigests: { graph: 'old-graph-digest' }, outputDigest: rawDigestOf('RFC-Dirs-Tree.json') },
  }));
  const earlier = new Date(Date.parse(COMPLETED_AT) - 60_000);
  for (const name of ['RFC.md', 'RFC-GRAPH.json']) utimesSync(join(directory, name), earlier, earlier);
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
});

test('C004 foreign absolute sourceFile paths fall back to local package inputs', (t) => {
  const { directory, ticketsPath } = fixture(t);
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({
    sourceFile: '/Users/otherpc/shyme/package/RFC.md',
    graphFile: '/Users/otherpc/shyme/package/RFC-GRAPH.json',
    steps: { '3': 'done' },
    completed_at: COMPLETED_AT,
    runs: 7,
  }));
  const rawDigestOf = (name) => createHash('sha256').update(readFileSync(join(directory, name))).digest('hex');
  writeFileSync(join(directory, 'RFC-GRAPHIFY-Status.json'), JSON.stringify({
    receipt: { sourceDigest: rawDigestOf('RFC.md'), outputDigest: rawDigestOf('RFC-GRAPH.json') },
  }));
  writeFileSync(join(directory, 'RFC-BOUNDIFY-Status.json'), JSON.stringify({
    receipt: {
      sourceDigest: rawDigestOf('RFC.md'),
      inputDigests: { graph: rawDigestOf('RFC-GRAPH.json') },
      outputDigest: rawDigestOf('RFC-Dirs-Tree.json'),
    },
  }));
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
});

test('C004 legacy graph proof accepts a stale graphify receipt when boundify consumed the current graph', (t) => {
  const { directory, ticketsPath } = fixture(t);
  writeFileSync(join(directory, 'CRYSTALIZE-Status.json'), JSON.stringify({
    steps: { '3': 'done' },
    completed_at: COMPLETED_AT,
    runs: 7,
  }));
  const rawDigestOf = (name) => createHash('sha256').update(readFileSync(join(directory, name))).digest('hex');
  writeFileSync(join(directory, 'RFC-GRAPHIFY-Status.json'), JSON.stringify({
    receipt: { sourceDigest: rawDigestOf('RFC.md'), outputDigest: 'old-graph-digest' },
  }));
  writeFileSync(join(directory, 'RFC-BOUNDIFY-Status.json'), JSON.stringify({
    receipt: {
      sourceDigest: rawDigestOf('RFC.md'),
      inputDigests: { graph: rawDigestOf('RFC-GRAPH.json') },
      outputDigest: rawDigestOf('RFC-Dirs-Tree.json'),
    },
  }));
  assert.equal(readCrystalFreshness(directory, ticketsPath).fresh, true);
});
