// Durable Human Gate Protocol session.
//
// The session is the only state that survives a turn boundary. It is written
// atomically and refuses two active gates at once.

import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { mkdirSync } from 'node:fs';

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
export class SessionError extends Error {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
  }
}

/**
 * @param {{mode: string, gate?: object|null}} input
 * @returns {object}
 */
export function createSession({ mode, gate = null }) {
  return {
    schema: 'fiveos-session/v1',
    mode,
    state: gate ? 'GATE_CARD' : 'AUTO',
    gate,
    activeGate: gate?.id ?? null,
    updatedAt: new Date().toISOString(),
  };
}

/** @param {string} path */
export function readSession(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}

/**
 * @param {string} path
 * @param {object} session
 */
export function writeSessionAtomic(path, session) {
  if (session.activeGate && session.gate?.id && session.activeGate !== session.gate.id) {
    throw new SessionError('ONE_ACTIVE_GATE', `${session.activeGate} is already active`);
  }
  const payload = { ...session, activeGate: session.gate?.id ?? session.activeGate ?? null, updatedAt: new Date().toISOString() };
  mkdirSync(dirname(path), { recursive: true });
  const temporary = `${path}.tmp.${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(payload, null, 2)}\n`, { mode: 0o600 });
  renameSync(temporary, path);
  return payload;
}

const DEFAULT_SESSION = join(homedir(), '.fiveos', 'agent', 'session.json');
const DEFAULT_BLOCKER = join(homedir(), '.fiveos', 'agent', 'blocker.json');

function option(args, name) {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const [command, ...rest] = process.argv.slice(2);
  const path = process.env.FIVEOS_AGENT_SESSION || DEFAULT_SESSION;
  if (command === 'read') {
    process.stdout.write(`${JSON.stringify(readSession(path))}\n`);
  } else if (command === 'write') {
    const input = JSON.parse(readFileSync(0, 'utf8'));
    writeSessionAtomic(path, input);
    process.stdout.write(`${JSON.stringify({ ok: true, path })}\n`);
  } else if (command === 'clear') {
    rmSync(path, { force: true });
    process.stdout.write(`${JSON.stringify({ ok: true, path })}\n`);
  } else if (command === 'block') {
    const blocker = {
      schema: 'fiveos-blocker/v1',
      gate: option(rest, '--id'),
      evidence: option(rest, '--evidence') ?? '',
      resume: option(rest, '--resume') ?? '',
      at: new Date().toISOString(),
    };
    const blockerPath = process.env.FIVEOS_AGENT_BLOCKER || DEFAULT_BLOCKER;
    mkdirSync(dirname(blockerPath), { recursive: true });
    writeFileSync(blockerPath, `${JSON.stringify(blocker, null, 2)}\n`, { mode: 0o600 });
    process.stdout.write(`${JSON.stringify({ ok: true, path: blockerPath })}\n`);
  } else {
    process.stderr.write('usage: session.mjs read|write|clear|block --id ID --evidence TEXT --resume TEXT\n');
    process.exitCode = 2;
  }
}
