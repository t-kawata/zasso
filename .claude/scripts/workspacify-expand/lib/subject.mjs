/**
 * Subject resolution, drift preflight, git baseline and law applicability.
 *
 * The subject root is the nearest ancestor carrying the stage-one manifest.
 * Drift is a refusal, never a silent baseline reset.
 */

import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { computeSelfHash } from '../../workspacify-tree/lib/render.mjs';

const TREE_MANIFEST = 'WORKSPACIFY-TREE-MANIFEST.json';
const LAW_SKILL = fileURLToPath(new URL('../../../skills/rust-interface-law/dist/skill.mjs', import.meta.url));

/** Walk upward to the nearest workspace root carrying the stage-one manifest. */
export function findWorkspaceRoot(startDir = process.cwd()) {
// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
  let cursor = resolve(startDir);
  while (true) {
    if (existsSync(join(cursor, TREE_MANIFEST))) return cursor;
    const parent = dirname(cursor);
    if (parent === cursor) throw new Error(`SUBJECT_ROOT_NOT_FOUND: no ${TREE_MANIFEST} above ${resolve(startDir)}`);
    cursor = parent;
  }
}

/** Compare the manifest, its self-hash and an optional expected root hash. */
export function checkDrift({ manifest, expectedManifestHash = null }) {
  const findings = [];
  const actualHash = computeSelfHash(manifest);
  if (expectedManifestHash && expectedManifestHash !== actualHash) {
    findings.push({
      code: 'DRIFT_REFUSED',
      field: 'expectedManifestHash',
      expected: expectedManifestHash,
      actual: actualHash,
    });
  }
  const recorded = manifest?.integrity?.manifest_hash;
  if (recorded && recorded !== actualHash) {
    findings.push({
      code: 'DRIFT_REFUSED',
      field: 'integrity.manifest_hash',
      expected: recorded,
      actual: actualHash,
    });
  }
  return { ok: findings.length === 0, findings, actualHash };
}

/** A dirty workspace is refused unless the caller recorded a baseline. */
export function checkGitBaseline({ statusPorcelain = '', baseline = null }) {
  const dirty = String(statusPorcelain).trim().length > 0;
  if (!dirty) return { ok: true, findings: [] };
  if (baseline) return { ok: true, findings: [], baseline };
  return {
    ok: false,
    findings: [{ code: 'DIRTY_WORKSPACE', detail: 'record a baseline before expanding a dirty workspace' }],
  };
}

/** Run rust-interface-law applies and record the result without writing attestation. */
export function runLawApplies({ root, paths = [], runner = null }) {
  const execute = runner ?? ((input) => spawnSync(process.execPath, [
    LAW_SKILL,
    'applies',
    '--root', input.root,
    '--paths', input.paths.join(','),
  ], { encoding: 'utf8' }));
  const result = execute({ root, paths });
  return {
    exitCode: result.status ?? result.exitCode ?? 3,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    attestationWritten: false,
    recordedInNotes: true,
  };
}
