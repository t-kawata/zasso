#!/usr/bin/env node
/**
 * Copy-only installer.
 *
 * The asset ledger decides which execution files travel; the installer never
 * hardcodes an asset directory name.
 */
const { cpSync, existsSync, mkdirSync, readFileSync } = require('node:fs');
const { dirname, join } = require('node:path');

const root = __dirname;
const target = process.argv[2] ?? process.cwd();
const skillName = 'fiveos-on-mac-okf';
const targetDir = join(target, '.claude/skills', skillName);

for (const directory of ['dist', 'okf-core', 'scripts', 'okf', 'source']) {
  const source = join(root, directory);
  if (!existsSync(source)) {
    process.stderr.write(`install: ${directory} is missing\n`);
    process.exit(1);
  }
  cpSync(source, join(targetDir, directory), { recursive: true });
}

const runtimeFixtures = join(root, 'tests/fixtures/runtime');
if (existsSync(runtimeFixtures)) {
  cpSync(runtimeFixtures, join(targetDir, 'tests/fixtures/runtime'), { recursive: true });
}

for (const file of [
  '.gitignore',
  'PRE-OKF-ORIGINAL.md',
  'atoms.lock.json',
  'SKILL.md',
  'DESIGN.md',
  'IMPLEMENTATION-LEFTOVERS.md',
  'package.json',
  'THIRD_PARTY_NOTICES.md',
]) {
  if (existsSync(join(root, file))) cpSync(join(root, file), join(targetDir, file));
}

const inventory = JSON.parse(readFileSync(join(root, 'source/asset-inventory.json'), 'utf8'));
for (const entry of inventory.entries ?? []) {
  const source = join(root, entry.asset);
  if (!existsSync(source)) {
    process.stderr.write(`install: asset missing: ${entry.asset}\n`);
    process.exit(1);
  }
  const destination = join(targetDir, entry.asset);
  mkdirSync(dirname(destination), { recursive: true });
  cpSync(source, destination);
}

process.stdout.write(`install: copied to ${targetDir}\n`);
