// Host prerequisite evaluator.
//
// The evaluator is pure so every refusal can be tested without a real host.

import { accessSync, constants } from 'node:fs';
import { join } from 'node:path';
import { ensureDir, runCommand, stateDir } from './lib/core.mjs';

export const REQUIRED_COMMANDS = Object.freeze(['node', 'ssh', 'scp', 'jq', 'python3', 'git']);

export function evaluateHost(facts) {
  const checks = [];
  const reasons = [];
  const record = (id, ok, detail) => {
    checks.push({ id, ok, detail });
    if (!ok) reasons.push(`${id}: ${detail}`);
  };

  record('platform', ['darwin', 'linux'].includes(facts.platform), `platform is ${facts.platform}`);
  record('state-root', facts.stateRootWritable !== false, 'the state root must be writable');
  for (const command of REQUIRED_COMMANDS) {
    record(`command:${command}`, facts.commands.has(command), `${command} is required`);
  }
  return { ok: reasons.length === 0, checks, reasons };
}

function commandExists(command) {
  return runCommand('which', [command]).exitCode === 0;
}

export function collectHostFacts() {
  const commands = new Set(REQUIRED_COMMANDS.filter(commandExists));
  let stateRootWritable = true;
  try {
    const root = stateDir();
    ensureDir(root);
    accessSync(root, constants.W_OK);
  } catch {
    stateRootWritable = false;
  }
  return {
    platform: process.platform === 'darwin' ? 'darwin' : process.platform,
    commands,
    stateRootWritable,
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const verdict = evaluateHost(collectHostFacts());
  process.stdout.write(`${JSON.stringify(verdict)}\n`);
  process.exitCode = verdict.ok ? 0 : 4;
}
