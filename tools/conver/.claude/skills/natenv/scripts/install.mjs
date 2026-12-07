// Project-to-home installation and the four external gate facts.
//
// Install is additive. It refuses a foreign natenv unless forced, and it never
// edits a shell profile.

import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  EXECUTABLE_FILE_MODE,
  PRIVATE_FILE_MODE,
  SKILL_ROOT,
  SkillError,
  ensureDir,
  isOnPath,
  nowIso,
} from './lib/core.mjs';
import { seedLabState } from './state.mjs';
import { verifyManifest } from './verify-assets.mjs';

function isDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function skipCopy(source) {
  return source.split(/[\\/]/).some((part) => ['node_modules', 'target', '.git'].includes(part));
}

export function verifyGateFacts({ targetHome, prefix, pathEnv = process.env.PATH }) {
  const targetSkill = join(targetHome, '.claude', 'skills', 'natenv');
  return {
    skillManifest: existsSync(join(targetSkill, 'SKILL.md')),
    assetMirror: isDirectory(join(targetSkill, 'natenv')),
    labState: existsSync(join(targetHome, '.natenv', 'state', 'lab.json')),
    cli: Boolean(prefix) && isOnPath('natenv', pathEnv),
  };
}

export function installSkill({ skillRoot, targetHome, sources = {}, install = {} }) {
  const { repoRoot = null, okfSource = null, fiveosSource = null } = sources;
  const { prefix = null, pathEnv = process.env.PATH, force = false } = install;
  const installPrefix = prefix ?? join(targetHome, '.local', 'bin');
  const targetSkill = join(targetHome, '.claude', 'skills', 'natenv');
  if (existsSync(targetSkill) && !existsSync(join(targetSkill, 'scripts', 'natenv.mjs'))) {
    if (!force) throw new SkillError('FOREIGN_NATENV', targetSkill);
    renameSync(targetSkill, `${targetSkill}.bak.${Date.now()}`);
  }
  mkdirSync(join(targetHome, '.claude', 'skills'), { recursive: true });
  cpSync(skillRoot, targetSkill, { recursive: true, filter: (source) => !skipCopy(source) });

  ensureDir(join(targetHome, '.natenv', 'state'));
  const installRecordPath = join(targetHome, '.natenv', 'state', 'install.json');
  const installRecord = {
    schema: 'natenv-install/v1',
    repo_root: repoRoot,
    okf_source: okfSource,
    fiveos_source: fiveosSource,
    installed_at: nowIso(),
  };
  if (existsSync(join(okfSource ?? '', 'source', 'manifest.toml'))) {
    const manifest = readFileSync(join(okfSource, 'source', 'manifest.toml'), 'utf8');
    const match = manifest.match(/source_set_sha256\s*=\s*"([0-9a-f]{64})"/);
    if (match) installRecord.okf_source_set_sha256 = match[1];
  }
  writeFileSync(installRecordPath, `${JSON.stringify(installRecord, null, 2)}\n`, { mode: PRIVATE_FILE_MODE });

  const labStatePath = join(targetHome, '.natenv', 'state', 'lab.json');
  seedLabState(labStatePath);

  ensureDir(installPrefix);
  const shimPath = join(installPrefix, 'natenv');
  const shim = `#!/usr/bin/env sh\nexec node "${join(targetSkill, 'scripts', 'natenv.mjs')}" "$@"\n`;
  writeFileSync(shimPath, shim, { mode: EXECUTABLE_FILE_MODE });
  chmodSync(shimPath, EXECUTABLE_FILE_MODE);

  const facts = verifyGateFacts({ targetHome, prefix: installPrefix, pathEnv });
  return {
    ok: Object.values(facts).every(Boolean),
    facts,
    targetSkill,
    prefix: installPrefix,
    installRecord,
  };
}

export function verifyInstall({ targetHome, prefix, pathEnv = process.env.PATH, manifestPath = null }) {
  const targetSkill = join(targetHome, '.claude', 'skills', 'natenv');
  const findings = [];
  const facts = verifyGateFacts({ targetHome, prefix, pathEnv });
  for (const [name, value] of Object.entries(facts)) {
    if (!value) findings.push({ code: 'GATE_FACT_MISSING', name });
  }
  const installRecord = join(targetHome, '.natenv', 'state', 'install.json');
  if (!existsSync(installRecord)) findings.push({ code: 'INSTALL_RECORD_MISSING', path: installRecord });
  if (manifestPath && existsSync(manifestPath)) {
    const verdict = verifyManifest({ targetRoot: join(targetSkill, 'natenv'), manifestPath });
    findings.push(...verdict.findings);
  }
  return { ok: findings.length === 0, findings, facts };
}

export function installMain() {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const skillRoot = SKILL_ROOT;
  const targetHome = option('--home') ?? process.env.HOME;
  const prefix = option('--prefix');
  try {
    const verdict = installSkill({
      skillRoot,
      targetHome,
      sources: {
        repoRoot: option('--repo'),
        okfSource: option('--okf'),
        fiveosSource: option('--fiveos'),
      },
      install: { prefix, force: args.includes('--force') },
    });
    process.stdout.write(`${JSON.stringify(verdict)}\n`);
    process.exitCode = verdict.ok ? 0 : 4;
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = error.code === 'FOREIGN_NATENV' ? 6 : 4;
  }
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  installMain();
}
