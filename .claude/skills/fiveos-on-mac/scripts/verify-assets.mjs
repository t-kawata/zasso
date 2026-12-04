// Verify the fiveos snapshot against its manifest.
//
// A mutable build path may change between runs; every other byte is checked.
// Sensitive file contents are never printed.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles } from './sync-assets.mjs';

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/**
 * @param {{targetRoot: string, manifestPath: string, hash?: (path: string) => string}} input
 * @returns {{ok: boolean, findings: Array<{code: string, path: string}>}}
 */
export function verifyManifest({ targetRoot, manifestPath, hash = hashFile }) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const findings = [];
  const known = new Set();
  for (const entry of manifest.entries ?? []) {
    known.add(entry.path);
    const path = join(targetRoot, entry.path);
    if (!existsSync(path)) {
      // A clone has no build cache; cargo recreates mutable paths on demand.
      if (!entry.mutable) findings.push({ code: 'ASSET_MISSING', path: entry.path });
      continue;
    }
    const stat = statSync(path);
    if (!entry.mutable && stat.size !== entry.size) {
      findings.push({ code: 'ASSET_SIZE_MISMATCH', path: entry.path });
    }
    if (!entry.mutable) {
      const digest = hash(path);
      if (digest !== entry.sha256) {
        findings.push({ code: 'ASSET_HASH_MISMATCH', path: entry.path });
      }
    }
    // git preserves only the executable bit. Private keys check out as 0644
    // and the runtime restores 0600, so read/write bits are not comparable.
    if ((stat.mode & 0o111) !== (entry.mode & 0o111)) {
      findings.push({ code: 'ASSET_MODE_MISMATCH', path: entry.path });
    }
  }
  for (const path of listFiles(targetRoot)) {
    if (!known.has(path)) findings.push({ code: 'ASSET_EXTRA', path });
  }
  return { ok: findings.length === 0, findings };
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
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
