// Self-check for the natenv control skill.
//
// It reports one JSON verdict and never provisions anything.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SKILL_ROOT, statePath } from './lib/core.mjs';
import { readInstallRecord } from './state.mjs';
import { parseInvocation } from './mode.mjs';
import { assertKnowledgeFresh, resolveOkfSkill } from './okf.mjs';
import { verifyManifest } from './verify-assets.mjs';
import { loadGateRegistry } from './gate.mjs';

function check(id, run) {
  try {
    return { id, ok: true, detail: run() };
  } catch (error) {
    return { id, ok: false, detail: String(error?.message ?? error) };
  }
}

export function runSelfCheck({ skillRoot = SKILL_ROOT } = {}) {
  const checks = [];
  checks.push(check('contract', () => {
    const text = readFileSync(join(skillRoot, 'SKILL.md'), 'utf8');
    for (const section of ['Non-interactive', 'Human Gate Protocol', 'OKF', 'Execution Assets', 'Safety', 'Limits']) {
      if (!text.toLowerCase().includes(section.toLowerCase())) throw new Error(`missing section ${section}`);
    }
    for (const mode of ['status', 'up', 'down', 'test', 'operate', 'build', 'qualify', 'install', 'verify', 'diagnose']) {
      if (!text.includes(mode)) throw new Error(`missing mode ${mode}`);
    }
    return 'ok';
  }));
  checks.push(check('mode', () => {
    const parsed = parseInvocation('up\ninstall the lab');
    if (parsed.mode !== 'up' || parsed.request !== 'install the lab') throw new Error('mode parse');
    return 'ok';
  }));
  checks.push(check('okf', () => {
    const okf = resolveOkfSkill({ skillRoot, installRecord: readInstallRecord() });
    const manifest = join(okf.path, 'source', 'manifest.toml');
    return assertKnowledgeFresh({ manifestPath: manifest }).sha256;
  }));
  checks.push(check('gates', () => {
    const registry = JSON.parse(readFileSync(join(skillRoot, 'gates.json'), 'utf8'));
    return loadGateRegistry(registry).steps.length;
  }));
  const manifest = join(skillRoot, 'natenv.manifest.json');
  if (existsSync(manifest)) {
    checks.push(check('assets', () => {
      const verdict = verifyManifest({ targetRoot: join(skillRoot, 'natenv'), manifestPath: manifest });
      if (!verdict.ok) throw new Error(JSON.stringify(verdict.findings.slice(0, 5)));
      return 'ok';
    }));
  } else {
    checks.push({ id: 'assets', ok: true, detail: 'ASSETS_PENDING' });
  }
  checks.push(check('install-record', () => (existsSync(statePath('install.json')) ? 'ok' : 'NOT_INSTALLED')));
  return { ok: checks.every((entry) => entry.ok), checks };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const verdict = runSelfCheck();
  process.stdout.write(`${JSON.stringify(verdict, null, 2)}\n`);
  process.exitCode = verdict.ok ? 0 : 1;
}
