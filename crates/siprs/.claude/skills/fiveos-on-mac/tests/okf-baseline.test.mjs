import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import test from 'node:test';
import { assertKnowledgeFresh, resolveKnowledgeBaseline } from '../scripts/okf.mjs';

// @verifies C001
// @verifies C002
// @verifies C007

const sha256 = (text) => createHash('sha256').update(text).digest('hex');

function fixture({
  baselineText = '# FiveOS\n',
  manifestHash = '0'.repeat(64),
  baselineRoleHash = null,
  withBaseline = true,
  withBuildRecord = true,
} = {}) {
  const root = mkdtempSync(join(tmpdir(), 'fiveos-okf-baseline-'));
  const okf = join(root, 'fiveos-on-mac-okf');
  mkdirSync(join(okf, 'source', 'baseline'), { recursive: true });
  const readme = join(root, 'README.md');
  writeFileSync(readme, baselineText);
  const digest = sha256(baselineText);
  if (withBaseline) {
    writeFileSync(join(okf, 'source/baseline/PRE-OKF-ORIGINAL.md'), baselineText);
  }
  writeFileSync(
    join(okf, 'source/manifest.toml'),
    `source_set_sha256 = "${'a'.repeat(64)}"\n[[file]]\npath = "sources/fiveos-readme.md"\nsha256 = "${manifestHash}"\n`,
  );
  const buildRecord = join(root, 'okf-builds.json');
  if (withBuildRecord) {
    writeFileSync(buildRecord, JSON.stringify({
      schema: 'okf-builds/v1',
      builds: [{
        skill: basename(okf),
        sources: [
          { alias: 'sources/fiveos-readme.md', sha256: baselineRoleHash ?? digest, role: 'baseline' },
          { alias: 'sources/revision.md', sha256: 'b'.repeat(64), role: 'revision' },
        ],
      }],
    }));
  }
  return { root, okf, readme, buildRecord, digest };
}

test('prefers the preserved baseline original over the combined source manifest', () => {
  const f = fixture({ manifestHash: '1'.repeat(64) });
  try {
    const verdict = resolveKnowledgeBaseline({
      okfRoot: f.okf,
      okfBuildRecordPath: f.buildRecord,
      okfManifestPath: join(f.okf, 'source/manifest.toml'),
    });
    assert.equal(verdict.source, 'baseline-file');
    assert.equal(verdict.sha256, f.digest);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('falls back to the build-record baseline role when the baseline file is absent', () => {
  const f = fixture({ withBaseline: false, manifestHash: '1'.repeat(64) });
  try {
    const verdict = resolveKnowledgeBaseline({
      okfRoot: f.okf,
      okfBuildRecordPath: f.buildRecord,
      okfManifestPath: join(f.okf, 'source/manifest.toml'),
    });
    assert.equal(verdict.source, 'build-record');
    assert.equal(verdict.sha256, f.digest);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('raises OKF_BASELINE_MISSING when no baseline, build record, or manifest exists', () => {
  const f = fixture({ withBaseline: false, withBuildRecord: false });
  try {
    rmSync(join(f.okf, 'source/manifest.toml'), { force: true });
    assert.throws(
      () => resolveKnowledgeBaseline({
        okfRoot: f.okf,
        okfBuildRecordPath: f.buildRecord,
        okfManifestPath: join(f.okf, 'source/manifest.toml'),
      }),
      (error) => error.code === 'OKF_BASELINE_MISSING',
    );
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('combined manifest cannot mask a valid preserved baseline', () => {
  const f = fixture({ manifestHash: '1'.repeat(64) });
  try {
    const verdict = assertKnowledgeFresh({
      snapshotReadmePath: f.readme,
      okfRoot: f.okf,
      okfBaselinePath: join(f.okf, 'source/baseline/PRE-OKF-ORIGINAL.md'),
      okfBuildRecordPath: f.buildRecord,
      okfManifestPath: join(f.okf, 'source/manifest.toml'),
    });
    assert.equal(verdict.source, 'baseline-file');
    assert.equal(verdict.sha256, f.digest);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('a tampered preserved baseline raises KNOWLEDGE_STALE', () => {
  const f = fixture({ manifestHash: '1'.repeat(64) });
  try {
    writeFileSync(join(f.okf, 'source/baseline/PRE-OKF-ORIGINAL.md'), '# FiveOS tampered\n');
    assert.throws(
      () => assertKnowledgeFresh({
        snapshotReadmePath: f.readme,
        okfRoot: f.okf,
        okfBaselinePath: join(f.okf, 'source/baseline/PRE-OKF-ORIGINAL.md'),
        okfBuildRecordPath: f.buildRecord,
        okfManifestPath: join(f.okf, 'source/manifest.toml'),
      }),
      /KNOWLEDGE_STALE/,
    );
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});

test('a build-only manifest still passes without a baseline artifact', () => {
  const f = fixture({ withBaseline: false, withBuildRecord: false });
  try {
    writeFileSync(
      join(f.okf, 'source/manifest.toml'),
      `source_set_sha256 = "${'a'.repeat(64)}"\n[[file]]\npath = "sources/fiveos-readme.md"\nsha256 = "${f.digest}"\n`,
    );
    const verdict = assertKnowledgeFresh({
      snapshotReadmePath: f.readme,
      okfManifestPath: join(f.okf, 'source/manifest.toml'),
    });
    assert.equal(verdict.sha256, f.digest);
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
