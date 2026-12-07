// Shared control-plane primitives.
//
// The pure decisions live in their own modules; this file owns only the
// process, path, and JSON boundaries they all need.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SKILL_ROOT = fileURLToPath(new URL('../..', import.meta.url));

export const DEFAULT_COMMAND_TIMEOUT_MS = 600000;
export const PRIVATE_FILE_MODE = 0o600;
export const EXECUTABLE_FILE_MODE = 0o755;
export const PRIVATE_DIR_MODE = 0o700;
export const EXECUTABLE_BITS = 0o111;
export const FILE_MODE_MASK = 0o777;

export const EXIT = Object.freeze({
  OK: 0,
  USAGE: 2,
  HUMAN: 3,
  PREREQUISITE: 4,
  PROVISION: 5,
  VALIDATION: 6,
  LOCK: 7,
  SHUTDOWN: 8,
  REDUCED: 9,
  INTERNAL: 10,
});

export const GATE_FACTS = Object.freeze({
  skillManifest: '~/.claude/skills/natenv/SKILL.md',
  assetMirror: '~/.claude/skills/natenv/natenv',
  labState: '~/.natenv/state/lab.json',
  cli: 'command -v natenv',
});

export class SkillError extends Error {
  constructor(code, detail = '') {
    super(detail ? `${code}: ${detail}` : code);
    this.code = code;
    this.detail = detail;
  }
}

export function stateHome() {
  return process.env.NATENV_HOME || join(homedir(), '.natenv');
}

export function stateDir() {
  return join(stateHome(), 'state');
}

export function statePath(name) {
  return join(stateDir(), name);
}

export function nowIso() {
  return new Date().toISOString();
}

export function ensureDir(path, mode = PRIVATE_DIR_MODE) {
  mkdirSync(path, { recursive: true, mode });
  return path;
}

export function readJson(path, fallback = null) {
  if (!existsSync(path)) return fallback;
  return JSON.parse(readFileSync(path, 'utf8'));
}

export function writeJsonAtomic(path, value, mode = PRIVATE_FILE_MODE) {
  ensureDir(dirname(path));
  const temporary = `${path}.tmp.${process.pid}`;
  writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode });
  renameSync(temporary, path);
  return value;
}

export function parseJson(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function runCommand(program, args, options = {}) {
  const result = spawnSync(program, args, {
    encoding: 'utf8',
    timeout: options.timeout ?? DEFAULT_COMMAND_TIMEOUT_MS,
    env: options.env ?? process.env,
    cwd: options.cwd,
  });
  return {
    exitCode: result.status ?? 1,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

export function isOnPath(command, pathEnv = process.env.PATH) {
  const directories = Array.isArray(pathEnv) ? pathEnv : String(pathEnv ?? '').split(':');
  return directories.some((directory) => {
    try {
      accessSync(join(directory, command), constants.X_OK);
      return true;
    } catch {
      return false;
    }
  });
}

export function hashFile(path) {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

export function listFiles(root) {
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) walk(path);
      else files.push(relative(root, path));
    }
  };
  walk(root);
  return files.sort();
}

