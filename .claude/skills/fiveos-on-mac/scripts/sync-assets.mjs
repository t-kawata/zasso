// Deterministic snapshot of docs/fiveos into the skill runtime asset tree.
//
// The snapshot is complete: scripts, payload, probes, wav, and the local key
// pair. Mutable build output and sensitive paths are marked in the manifest.

import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

/** List every file under a directory, sorted by relative path. */
export function listFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(relative(root, path));
    }
  };
  walk(root);
  return files.sort();
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function isMutable(path) {
  return path.startsWith('probes/audio/target/');
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function isSensitive(path) {
  return path === 'null' || path === 'null.pub' || path.startsWith('keys/');
}

/**
 * Copy the source tree and write the manifest.
 *
 * @param {{sourceRoot: string, targetRoot: string, manifestPath: string}} input
 * @returns {{entries: object[], totals: {files: number, bytes: number}}}
 */
export function syncAssets({ sourceRoot, targetRoot, manifestPath }) {
  rmSync(targetRoot, { recursive: true, force: true });
  mkdirSync(dirname(targetRoot), { recursive: true });
  cpSync(sourceRoot, targetRoot, { recursive: true, preserveTimestamps: true });

  const entries = listFiles(sourceRoot).map((path) => {
    const sourcePath = join(sourceRoot, path);
    const stat = statSync(sourcePath);
    return {
      path,
      size: stat.size,
      mode: stat.mode & 0o777,
      sha256: hashFile(sourcePath),
      mutable: isMutable(path),
      sensitive: isSensitive(path),
    };
  });
  const totals = {
    files: entries.length,
    bytes: entries.reduce((total, entry) => total + entry.size, 0),
  };
  const manifest = {
    schema: 'fiveos-asset-snapshot/v1',
    source: sourceRoot,
    syncedAt: new Date().toISOString(),
    totals,
    entries,
  };
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { entries, totals };
}

/** CLI: --source <dir> --target <dir> --manifest <file> [--check] */
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function main() {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const sourceRoot = option('--source');
  const targetRoot = option('--target');
  const manifestPath = option('--manifest');
  if (!sourceRoot || !targetRoot || !manifestPath) {
    process.stderr.write('usage: sync-assets.mjs --source DIR --target DIR --manifest FILE\n');
    process.exitCode = 2;
    return;
  }
  const result = syncAssets({ sourceRoot, targetRoot, manifestPath });
  process.stdout.write(`${JSON.stringify({ ok: true, totals: result.totals })}\n`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  main();
}
