// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Generic artifact discovery and digest checks. No project-specific path or id.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { advisory } from './finding.mjs';

export const LINK_MANIFEST_NAME = 'ASSIST-ARTIFACT-LINKS.json';
export const CONVENTIONAL_FILES = Object.freeze([
  'Tickets.json',
  'RFC.md',
  'RFC-GRAPH.json',
  'RFC-Dirs-Tree.json',
  'SEQUENCES.json',
  'WORKSPACIFY-IMPLEMENTATION-ORDER.json',
  'SMOOTH-VERDICT.json',
  '.conver-history.jsonl',
]);
export const CONVENTIONAL_DIRECTORIES = Object.freeze(['specs', 'certificates']);

/** Walk up from start to the first directory holding a conver root marker. */
export function findWorkspaceRoot(start = process.cwd()) {
  let cursor = resolve(start);
  for (;;) {
    if (existsSync(join(cursor, 'WORKSPACIFY-TREE-MANIFEST.json'))
      || existsSync(join(cursor, 'Tickets.json'))) {
      return cursor;
    }
    const parent = dirname(cursor);
    if (parent === cursor) return null;
    cursor = parent;
  }
}

/** SHA-256 of one file. */
export function sha256File(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** One entry per conventional file and directory. */
export function inventoryArtifacts(workspaceRoot) {
  const entries = [];
  for (const name of CONVENTIONAL_FILES) {
    const path = join(workspaceRoot, name);
    if (!existsSync(path)) {
      entries.push({ kind: 'file', name, path, exists: false, digest: null });
      continue;
    }
    let digest = null;
    try {
      digest = sha256File(path);
    } catch {
      digest = null;
    }
    entries.push({ kind: 'file', name, path, exists: true, digest });
  }
  for (const name of CONVENTIONAL_DIRECTORIES) {
    const path = join(workspaceRoot, name);
    const exists = existsSync(path);
    let count = 0;
    if (exists) {
      try {
        count = readdirSync(path).length;
      } catch {
        count = 0;
      }
    }
    entries.push({ kind: 'directory', name, path, exists, count });
  }
  return entries;
}

/** Read the optional link manifest; null means "not configured". */
export function readLinkManifest(workspaceRoot) {
  const path = join(workspaceRoot, LINK_MANIFEST_NAME);
  if (!existsSync(path)) return { status: 'missing', links: null, finding: null };
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return { status: 'readable', links: Array.isArray(parsed.links) ? parsed.links : [], finding: null };
  } catch (error) {
    return {
      status: 'unreadable',
      links: null,
      finding: advisory({
        code: 'UNREADABLE_LINK_MANIFEST',
        subject: LINK_MANIFEST_NAME,
        why: `the link manifest is not valid JSON: ${error.message}`,
        fix: 'repair ASSIST-ARTIFACT-LINKS.json or remove it',
        recheck: 'assist doctor exits 0 without an unreadable-link finding',
      }),
    };
  }
}

/** Compare the declared artifact links with the actual files. */
export function checkArtifactLinks(workspaceRoot) {
  const manifest = readLinkManifest(workspaceRoot);
  if (manifest.status === 'missing') {
    return { status: 'no-link-manifest', links: [], stale: [], missing: [], findings: [] };
  }
  if (manifest.status === 'unreadable') {
    return { status: 'unreadable-link-manifest', links: [], stale: [], missing: [], findings: [manifest.finding] };
  }

  const links = [];
  const stale = [];
  const missing = [];
  for (const link of manifest.links) {
    const from = String(link.from ?? '');
    const to = String(link.to ?? '');
    const fix = typeof link.fix === 'string' && link.fix.length > 0
      ? link.fix
      : `regenerate ${to} from ${from}`;
    const target = join(workspaceRoot, to);
    if (!existsSync(target)) {
      const entry = { from, to, status: 'missing', fix };
      links.push(entry);
      missing.push(entry);
      continue;
    }
    const actual = sha256File(target);
    const expected = String(link.expectedDigest ?? '');
    if (actual !== expected) {
      const entry = { from, to, status: 'stale', expected, actual, fix };
      links.push(entry);
      stale.push(entry);
      continue;
    }
    links.push({ from, to, status: 'fresh', expected, actual, fix: null });
  }

  return { status: 'checked', links, stale, missing, findings: [] };
}
