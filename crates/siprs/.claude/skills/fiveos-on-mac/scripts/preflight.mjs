// Apple Silicon macOS host gate.
//
// The evaluator is pure so every refusal can be tested without a real host.

import { execFileSync } from 'node:child_process';

export const REQUIRED_COMMANDS = Object.freeze([
  'bash', 'curl', 'jq', 'shasum', 'ssh', 'ssh-keygen', 'scp', 'shlock',
  'hdiutil', 'uuidgen', 'security', 'python3', 'openssl', 'cargo', 'node',
]);

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function versionAtLeast(actual, minimumMajor) {
  const major = Number.parseInt(String(actual).split('.')[0], 10);
  return Number.isFinite(major) && major >= minimumMajor;
}

/**
 * @param {{unameS: string, unameM: string, arm64: string, macos: string, commands: Set<string>}} facts
 * @returns {{ok: boolean, checks: Array<{id: string, ok: boolean, detail: string}>, reasons: string[]}}
 */
export function evaluateHost(facts) {
  const checks = [];
  const reasons = [];
  const record = (id, ok, detail) => {
    checks.push({ id, ok, detail });
    if (!ok) reasons.push(`${id}: ${detail}`);
  };

  record('os', facts.unameS === 'Darwin', `Darwin is required; uname -s is ${facts.unameS}`);
  record('arch', facts.unameM === 'arm64', `uname -m is ${facts.unameM}`);
  record('apple', String(facts.arm64) === '1', `hw.optional.arm64 is ${facts.arm64}`);
  record('macos', versionAtLeast(facts.macos, 15), `macOS is ${facts.macos}`);
  for (const command of REQUIRED_COMMANDS) {
    record(`command:${command}`, facts.commands.has(command), `${command} is required`);
  }
  return { ok: reasons.length === 0, checks, reasons };
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function commandExists(command) {
  try {
    execFileSync('which', [command], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function readCommand(command, args) {
  try {
    return execFileSync(command, args, { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}

/** Collect the facts from the real host. */
export function collectHostFacts() {
  const commands = new Set(REQUIRED_COMMANDS.filter(commandExists));
  return {
    unameS: readCommand('uname', ['-s']),
    unameM: readCommand('uname', ['-m']),
    arm64: readCommand('sysctl', ['-n', 'hw.optional.arm64']),
    macos: readCommand('sw_vers', ['-productVersion']),
    commands,
  };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const verdict = evaluateHost(collectHostFacts());
  process.stdout.write(`${JSON.stringify(verdict)}\n`);
  process.exitCode = verdict.ok ? 0 : 4;
}
