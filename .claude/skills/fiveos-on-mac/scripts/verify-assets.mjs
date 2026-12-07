// Verify the fiveos snapshot against its manifest.
//
// A mutable build path may change between runs; every other byte is checked.
// Sensitive file contents are never printed.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_MUTABLE_ROOTS, isUnderMutableRoot, listFiles } from './sync-assets.mjs';

function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/**
 * A manifest written before mutable roots existed still names mutable files as
 * entries. Derive the root from the `target` segment so old snapshots keep
 * verifying after an upgrade.
 */
function deriveMutableRoots(manifest) {
  if (Array.isArray(manifest.mutable_roots)) return manifest.mutable_roots;
  const roots = new Set();
  for (const entry of manifest.entries ?? []) {
    if (!entry.mutable) continue;
    const segments = entry.path.split('/');
    const targetIndex = segments.indexOf('target');
    const root = targetIndex === -1
      ? segments.slice(0, -1).join('/')
      : segments.slice(0, targetIndex + 1).join('/');
    if (root) roots.add(root);
  }
  return roots.size > 0 ? [...roots] : [...DEFAULT_MUTABLE_ROOTS];
}

/**
 * @param {{targetRoot: string, manifestPath: string, hash?: (path: string) => string}} input
 * @returns {{ok: boolean, findings: Array<{code: string, path: string}>, mutable_roots: string[], mutableExtraIgnored: number, mutableMissingIgnored: number}}
 */
export function verifyManifest({ targetRoot, manifestPath, hash = hashFile }) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const mutableRoots = deriveMutableRoots(manifest);
  const findings = [];
  const known = new Set();
  let mutableExtraIgnored = 0;
  let mutableMissingIgnored = 0;
  for (const entry of manifest.entries ?? []) {
    known.add(entry.path);
    const mutable = Boolean(entry.mutable) || isUnderMutableRoot(entry.path, mutableRoots);
    const path = join(targetRoot, entry.path);
    if (!existsSync(path)) {
      // A clone has no build cache; cargo recreates mutable paths on demand.
      if (mutable) mutableMissingIgnored += 1;
      else findings.push({ code: 'ASSET_MISSING', path: entry.path });
      continue;
    }
    if (mutable) continue;
    const stat = statSync(path);
    if (stat.size !== entry.size) {
      findings.push({ code: 'ASSET_SIZE_MISMATCH', path: entry.path });
    }
    const digest = hash(path);
    if (digest !== entry.sha256) {
      findings.push({ code: 'ASSET_HASH_MISMATCH', path: entry.path });
    }
    // git preserves only the executable bit. Private keys check out as 0644
    // and the runtime restores 0600, so read/write bits are not comparable.
    if ((stat.mode & 0o111) !== (entry.mode & 0o111)) {
      findings.push({ code: 'ASSET_MODE_MISMATCH', path: entry.path });
    }
  }
  for (const path of listFiles(targetRoot)) {
    if (known.has(path)) continue;
    if (isUnderMutableRoot(path, mutableRoots)) mutableExtraIgnored += 1;
    else findings.push({ code: 'ASSET_EXTRA', path });
  }
  return {
    ok: findings.length === 0,
    findings,
    mutable_roots: mutableRoots,
    mutableExtraIgnored,
    mutableMissingIgnored,
  };
}

function main() {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const targetRoot = option('--target');
  const manifestPath = option('--manifest');
  if (!targetRoot || !manifestPath) {
    process.stderr.write('usage: verify-assets.mjs --target DIR --manifest FILE\n');
    process.exitCode = 2;
    return;
  }
  const verdict = verifyManifest({ targetRoot, manifestPath });
  process.stdout.write(`${JSON.stringify(verdict)}\n`);
  process.exitCode = verdict.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main();
}
