// Knowledge-plane resolution for fiveos-on-mac.
//
// Every factual lookup goes through the sibling fiveos-on-mac-okf skill. This
// module never reads the FiveOS guide directly.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MAX_OKF_OUTPUT_BYTES = 32 * 1024 * 1024;

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
export class SkillError extends Error {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.detail = detail;
  }
}

/**
 * Resolve the OKF skill in precedence order: explicit environment, sibling of
 * this skill, then the repository-level sibling.
 *
 * @param {{env: Record<string, string|undefined>, skillRoot: string, exists?: (path: string) => boolean}} input
 * @returns {{path: string}}
 */
export function resolveOkfSkill({ env = process.env, skillRoot, exists = existsSync }) {
  const candidates = [];
  if (env.FIVEOS_OKF_SKILL) candidates.push(env.FIVEOS_OKF_SKILL);
  candidates.push(join(skillRoot, '..', 'fiveos-on-mac-okf'));
  candidates.push(join(skillRoot, 'fiveos-on-mac-okf'));
  for (const candidate of candidates) {
    const resolved = join(candidate);
    if (exists(join(resolved, 'dist/skill.mjs'))) {
      return { path: resolved };
    }
  }
  throw new SkillError('OKF_UNAVAILABLE', 'fiveos-on-mac-okf was not found beside the skill');
}

/**
 * Compare the snapshot README with the OKF source manifest.
 *
 * @param {{snapshotReadmePath: string, okfManifestPath: string, read?: (path: string) => string}} input
 * @returns {{sha256: string}}
 */
export function assertKnowledgeFresh({ snapshotReadmePath, okfManifestPath, read = (path) => readFileSync(path, 'utf8') }) {
  const readme = read(snapshotReadmePath);
  const sha256 = createHash('sha256').update(readme).digest('hex');
  const manifest = read(okfManifestPath);
  // The manifest starts with source_set_sha256; the per-file digest is the one
  // that must match the snapshot README.
  const fileSection = manifest.includes('[[file]]') ? manifest.slice(manifest.indexOf('[[file]]')) : manifest;
  const match = fileSection.match(/sha256\s*=\s*"([0-9a-f]{64})"/);
  if (!match) {
    throw new SkillError('OKF_UNAVAILABLE', `no source hash in ${okfManifestPath}`);
  }
  if (match[1] !== sha256) {
    throw new SkillError('KNOWLEDGE_STALE', 'the snapshot README differs from the OKF source manifest');
  }
  return { sha256 };
}

/**
 * Run one OKF CLI query and return its stdout.
 *
 * @param {{okfPath: string, args: string[], execFileSync: Function}} input
 * @returns {string}
 */
export function runOkfQuery({ okfPath, args, execFileSync }) {
  try {
    return execFileSync(process.execPath, [join(okfPath, 'dist/skill.mjs'), ...args], {
      encoding: 'utf8',
      maxBuffer: MAX_OKF_OUTPUT_BYTES,
    });
  } catch (error) {
    throw new SkillError('OKF_QUERY_FAILED', String(error?.stderr ?? error?.message ?? error));
  }
}

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [command, ...rest] = process.argv.slice(2);
  const okf = resolveOkfSkill({ env: process.env, skillRoot });
  if (command === 'resolve') {
    process.stdout.write(`${okf.path}\n`);
  } else if (command === 'query') {
    process.stdout.write(runOkfQuery({ okfPath: okf.path, args: rest, execFileSync }));
  } else if (command === 'freshness') {
    const verdict = assertKnowledgeFresh({
      snapshotReadmePath: join(skillRoot, 'fiveos/README.md'),
      okfManifestPath: join(okf.path, 'source/manifest.toml'),
    });
    process.stdout.write(`${JSON.stringify({ ok: true, ...verdict })}\n`);
  } else {
    process.stderr.write('usage: okf.mjs resolve|freshness|query <okf-args...>\n');
    process.exitCode = 2;
  }
}
