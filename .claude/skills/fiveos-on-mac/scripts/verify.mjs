// Self-check for the fiveos-on-mac skill.
//
// Runs without provisioning and reports one JSON verdict. It is the command a
// reviewer or the skill itself runs after a change.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseInvocation } from './mode.mjs';
import { collectHostFacts, evaluateHost } from './preflight.mjs';
import { resolveOkfSkill, assertKnowledgeFresh } from './okf.mjs';
import { verifyManifest } from './verify-assets.mjs';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));

function check(id, run) {
  try {
    const detail = run();
    return { id, ok: true, detail };
  } catch (error) {
    return { id, ok: false, detail: String(error?.message ?? error) };
  }
}

/**
 * Repair is requested only for a real integrity failure. A mutable rebuild is
 * already normalized by the asset verifier and must not block boot.
 */
export function summarizeSelfCheck(checks) {
  const ok = checks.every((entry) => entry.ok);
  return {
    ok,
    repair_required: checks.some((entry) => entry.id === 'assets' && !entry.ok),
    checks,
  };
}

export function runSelfCheck() {
  const checks = [];
  checks.push(check('mode', () => {
    const parsed = parseInvocation('up\ninstall the audio path');
    if (parsed.mode !== 'up' || parsed.request !== 'install the audio path') throw new Error('mode parse');
    return 'ok';
  }));
  checks.push(check('host', () => {
    const verdict = evaluateHost(collectHostFacts());
    if (!verdict.ok) throw new Error(verdict.reasons.join('; '));
    return 'ok';
  }));
  checks.push(check('okf', () => resolveOkfSkill({ env: process.env, skillRoot }).path));
  checks.push(check('freshness', () => {
    const okf = resolveOkfSkill({ env: process.env, skillRoot });
    const verdict = assertKnowledgeFresh({
      snapshotReadmePath: join(skillRoot, 'fiveos/README.md'),
      okfRoot: okf.path,
      okfBuildRecordPath: process.env.FIVEOS_OKF_BUILD_RECORD
        ?? join(skillRoot, '..', '..', '..', 'target/okf/okf-builds.json'),
      okfManifestPath: join(okf.path, 'source/manifest.toml'),
    });
    return verdict.sha256;
  }));
  checks.push(check('contract', () => {
    const text = readFileSync(join(skillRoot, 'SKILL.md'), 'utf8');
    for (const forbidden of [/192\.168\./, /\bM0[1-9]\b/, /\bS\d{2}\b/, /\bG\d{2}\b/]) {
      if (forbidden.test(text)) throw new Error(`forbidden fact ${forbidden}`);
    }
    for (const required of ['Human Gate Protocol', 'fiveos-on-mac-okf', 'Non-interactive']) {
      if (!text.includes(required)) throw new Error(`missing section ${required}`);
    }
    return 'ok';
  }));
  const manifest = join(skillRoot, 'fiveos.manifest.json');
  if (existsSync(manifest)) {
    checks.push(check('assets', () => {
      const verdict = verifyManifest({ targetRoot: join(skillRoot, 'fiveos'), manifestPath: manifest });
      if (!verdict.ok) throw new Error(JSON.stringify(verdict.findings.slice(0, 5)));
      return 'ok';
    }));
  }
  return summarizeSelfCheck(checks);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const verdict = runSelfCheck();
  process.stdout.write(`${JSON.stringify(verdict, null, 2)}\n`);
  process.exitCode = verdict.ok ? 0 : 1;
}
