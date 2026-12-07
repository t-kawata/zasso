// Deterministic snapshot of the canonical natenv-okf execution assets.
//
// The snapshot is the runtime copy; the manifest is its integrity record.

import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FILE_MODE_MASK, hashFile, listFiles } from './lib/core.mjs';
import { verifyManifest } from './verify-assets.mjs';

export { verifyManifest };

function isMutable(path) {
  return path.startsWith('artifacts/');
}

function isSensitive(path) {
  return path.startsWith('private/') || path.startsWith('keys/');
}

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
      mode: stat.mode & FILE_MODE_MASK,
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
    schema: 'natenv-asset-snapshot/v1',
    source: sourceRoot,
    syncedAt: new Date().toISOString(),
    totals,
    entries,
  };
  mkdirSync(dirname(manifestPath), { recursive: true });
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  return { entries, totals };
}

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
