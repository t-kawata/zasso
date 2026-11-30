import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { computeSelfHash } from '../../../.claude/scripts/workspacify-tree/lib/render.mjs';
import { sha256Hex } from '../../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import { normalizeTextBytes } from '../../../.claude/scripts/workspacify-tree/lib/normalization.mjs';
import { applyExpansion } from '../../../.claude/scripts/workspacify-expand/run.mjs';
import { DEFAULT_SPEC_TEXT, makeDecisions, materializeSeedFixture } from '../../workspacify-allocate/helpers/build-valid-manifest.mjs';
import { stageAllocateDecisions } from '../../workspacify-allocate/helpers/stage-allocate-decisions.mjs';

const ALLOCATE_RUN = fileURLToPath(new URL('../../../.claude/scripts/workspacify-allocate/run.mjs', import.meta.url));
const EXPLAIN_SEED_RUN = fileURLToPath(new URL('../../../.claude/scripts/explain-seed/run.mjs', import.meta.url));

test('a populated workspace receives the new package and seeds through the default readiness path', () => {
  const fixture = materializeSeedFixture();
  const { dir } = fixture;
  try {
    writeFileSync(join(dir, 'SYSTEM-DESIGN.md'), DEFAULT_SPEC_TEXT);
    rmSync(join(dir, 'spec.md'));
    const manifestPath = join(dir, 'WORKSPACIFY-TREE-MANIFEST.json');
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    manifest.input = {
      ...manifest.input,
      spec_path: 'SYSTEM-DESIGN.md',
      source_hash: sha256Hex(normalizeTextBytes(Buffer.from(DEFAULT_SPEC_TEXT)).bytes),
    };
    manifest.integrity.manifest_hash = computeSelfHash(manifest);
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    stageAllocateDecisions(dir, makeDecisions(manifest));

    mkdirSync(join(dir, 'crates', 'protocol', 'alpha'), { recursive: true });
    mkdirSync(join(dir, 'crates', 'protocol', 'beta'), { recursive: true });
    writeFileSync(join(dir, 'crates', 'protocol', 'alpha', 'marker.txt'), 'existing\n');
    mkdirSync(join(dir, 'workspacify', 'expand'), { recursive: true });
    writeFileSync(join(dir, 'workspacify', 'expand', 'REQUEST.json'), `${JSON.stringify({
      schema_version: 1,
      request_id: 'req-e2e-1',
      design_changes: [{ anchor: 'Alpha', mode: 'append', content: 'Gamma is required by alpha.\n', packages: ['gamma'] }],
      packages: [{
        name: 'gamma',
        path: 'crates/protocol/gamma',
        layer: 'protocol',
        kind: 'production-library',
        responsibilities: ['own the gamma contract'],
      }],
      boundaries: [],
      provenance: { ticket: 'PX-463' },
    }, null, 2)}\n`);

    const applied = applyExpansion({ workspaceRoot: dir });
    assert.equal(applied.ok, true, JSON.stringify(applied.readiness ?? applied));
    assert.equal(applied.status, 'APPLIED');
    assert.ok(applied.seedWriteCount >= 3);
    assert.ok(existsSync(join(dir, 'crates', 'protocol', 'gamma', 'RFC-SEED.md')));
    assert.equal(readFileSync(join(dir, 'crates', 'protocol', 'alpha', 'marker.txt'), 'utf8'), 'existing\n');
    const gammaSeed = readFileSync(join(dir, 'crates', 'protocol', 'gamma', 'RFC-SEED.md'), 'utf8');
    const finalHash = sha256Hex(normalizeTextBytes(readFileSync(join(dir, 'SYSTEM-DESIGN.md'), 'utf8')).bytes);
    assert.match(gammaSeed, new RegExp(finalHash));
    assert.ok(existsSync(join(dir, 'WORKSPACIFY-ALLOCATE-MANIFEST.json')));

    const validate = spawnSync(process.execPath, [ALLOCATE_RUN, 'validate'], { cwd: dir, encoding: 'utf8' });
    assert.equal(validate.status, 0, validate.stderr);
    const plan = spawnSync(process.execPath, [ALLOCATE_RUN, 'plan'], { cwd: dir, encoding: 'utf8' });
    assert.equal(plan.status, 1);
    const gate = spawnSync(process.execPath, [ALLOCATE_RUN, 'gate'], { cwd: dir, encoding: 'utf8' });
    assert.equal(gate.status, 0, gate.stderr);
    const extend = spawnSync(process.execPath, [ALLOCATE_RUN, 'extend'], { cwd: dir, encoding: 'utf8' });
    assert.equal(extend.status, 0, extend.stderr);
    assert.ok(extend.stdout.includes('"addedPackageCount":0'));
    assert.ok(extend.stdout.includes('"createdSeedCount":0'));
    const explain = spawnSync(process.execPath, [EXPLAIN_SEED_RUN, 'info', join(dir, 'crates', 'protocol', 'gamma', 'RFC-SEED.md')], { cwd: dir, encoding: 'utf8' });
    assert.equal(explain.status, 0, explain.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
