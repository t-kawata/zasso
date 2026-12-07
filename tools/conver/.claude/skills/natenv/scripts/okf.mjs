// Knowledge-plane resolution for natenv.
//
// Every factual lookup goes through the sibling natenv-okf skill. This module
// never reads the guide, the OKF pages, or the canonical asset root directly.

import { execFileSync as nodeExecFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SkillError } from './lib/core.mjs';

export { SkillError };

const MAX_OKF_OUTPUT_BYTES = 32 * 1024 * 1024;

export function resolveOkfSkill({ env = process.env, skillRoot, exists = existsSync, installRecord = null }) {
  const candidates = [];
  if (env.NATENV_OKF_SKILL) candidates.push(env.NATENV_OKF_SKILL);
  if (installRecord?.okf_source) candidates.push(installRecord.okf_source);
  candidates.push(join(skillRoot, '..', 'natenv-okf'));
  candidates.push(join(skillRoot, 'natenv-okf'));
  if (installRecord?.repo_root) candidates.push(join(installRecord.repo_root, '.claude', 'skills', 'natenv-okf'));
  for (const candidate of candidates) {
    if (exists(join(candidate, 'dist/skill.mjs'))) return { path: candidate };
  }
  throw new SkillError('OKF_UNAVAILABLE', 'natenv-okf was not found beside the control skill');
}

export function assertKnowledgeFresh({ manifestPath, recordedHash, read = (path) => readFileSync(path, 'utf8') }) {
  const manifest = read(manifestPath);
  const match = manifest.match(/source_set_sha256\s*=\s*"([0-9a-f]{64})"/);
  if (!match) throw new SkillError('OKF_UNAVAILABLE', `no source hash in ${manifestPath}`);
  if (recordedHash && recordedHash !== match[1]) {
    throw new SkillError('KNOWLEDGE_STALE', 'the OKF source set differs from the installed record');
  }
  return { sha256: match[1] };
}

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

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [command, ...rest] = process.argv.slice(2);
  const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
  if (command === 'resolve') {
    process.stdout.write(`${resolveOkfSkill({ skillRoot }).path}\n`);
  } else if (command === 'query') {
    const okf = resolveOkfSkill({ skillRoot });
    process.stdout.write(runOkfQuery({ okfPath: okf.path, args: rest, execFileSync: nodeExecFileSync }));
  } else {
    process.stderr.write('usage: okf.mjs resolve|query <okf-args...>\n');
    process.exitCode = 2;
  }
}
