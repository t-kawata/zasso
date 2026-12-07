// Knowledge-plane resolution for fiveos-on-mac.
//
// Every factual lookup goes through the sibling fiveos-on-mac-okf skill. This
// module never reads the FiveOS guide directly.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MAX_OKF_OUTPUT_BYTES = 32 * 1024 * 1024;

export class SkillError extends Error {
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

const BASELINE_SOURCE_PATH = 'source/baseline/PRE-OKF-ORIGINAL.md';
const BASELINE_ROLE = 'baseline';

function sha256Text(text) {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * Resolve the digest the snapshot README must match.
 *
 * Priority: the preserved pre-update original, then the baseline role recorded
 * by the canonical OKF build, then the legacy single-source manifest. The
 * combined source-set hash written by an update is never a freshness signal.
 *
 * @param {{okfRoot?: string|null, okfBuildRecordPath?: string|null, okfManifestPath?: string|null, read?: Function, exists?: Function}} input
 * @returns {{source: string, path: string, sha256: string}}
 */
export function resolveKnowledgeBaseline({
  okfRoot = null,
  okfBuildRecordPath = null,
  okfManifestPath = null,
  read = (path) => readFileSync(path, 'utf8'),
  exists = existsSync,
}) {
  if (okfRoot) {
    const baselinePath = join(okfRoot, BASELINE_SOURCE_PATH);
    if (exists(baselinePath)) {
      return { source: 'baseline-file', path: baselinePath, sha256: sha256Text(read(baselinePath)) };
    }
  }
  if (okfBuildRecordPath && exists(okfBuildRecordPath)) {
    const record = JSON.parse(read(okfBuildRecordPath));
    const builds = Array.isArray(record.builds) ? record.builds : [];
    const skill = okfRoot ? basename(okfRoot) : null;
    const build = builds.find((entry) => entry.skill === skill)
      ?? builds.find((entry) => (entry.sources ?? []).some((source) => source.role === BASELINE_ROLE));
    const baseline = (build?.sources ?? []).find((source) => source.role === BASELINE_ROLE);
    if (baseline?.sha256) {
      return { source: 'build-record', path: okfBuildRecordPath, sha256: baseline.sha256 };
    }
  }
  if (okfManifestPath && exists(okfManifestPath)) {
    const manifest = read(okfManifestPath);
    const fileSection = manifest.includes('[[file]]') ? manifest.slice(manifest.indexOf('[[file]]')) : manifest;
    const match = fileSection.match(/sha256\s*=\s*"([0-9a-f]{64})"/);
    if (match) {
      return { source: 'manifest', path: okfManifestPath, sha256: match[1] };
    }
  }
  throw new SkillError('OKF_BASELINE_MISSING', 'no preserved baseline, build-record baseline, or source manifest');
}

/**
 * Compare the snapshot README with the freshness baseline.
 *
 * @param {{snapshotReadmePath: string, okfRoot?: string|null, okfBaselinePath?: string|null, okfBuildRecordPath?: string|null, okfManifestPath?: string|null, read?: Function, exists?: Function}} input
 * @returns {{sha256: string, source: string, path: string}}
 */
export function assertKnowledgeFresh({
  snapshotReadmePath,
  okfRoot = null,
  okfBuildRecordPath = null,
  okfManifestPath = null,
  read = (path) => readFileSync(path, 'utf8'),
  exists = existsSync,
}) {
  const readme = read(snapshotReadmePath);
  const sha256 = sha256Text(readme);
  const baseline = resolveKnowledgeBaseline({ okfRoot, okfBuildRecordPath, okfManifestPath, read, exists });
  if (baseline.sha256 !== sha256) {
    throw new SkillError('KNOWLEDGE_STALE', `the snapshot README differs from the ${baseline.source} baseline`);
  }
  return { sha256, source: baseline.source, path: baseline.path };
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
