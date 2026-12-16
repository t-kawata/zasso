/**
 * Material resolution for /workspacify-expand.
 *
 * Material files and directories are evidence for the authored REQUEST, never a
 * path selector for the workspace. Resolution is read-only: every regular file
 * is hashed so the expansion can record what informed it, and a symlink is
 * refused rather than followed outside the material set.
 */

import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

import { sha256Hex } from '../../workspacify-tree/lib/hash.mjs';

const RERUN = 'node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-expand/run.mjs material <paths...>';

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding(input) {
  const {
    code,
    argument = null,
    path = null,
    cause,
    fix,
    triedBases = undefined,
  } = input;
  return {
    code,
    argument,
    path,
    cause,
    fix,
    ...(triedBases ? { triedBases } : {}),
    rerun: RERUN,
  };
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function expandHome(value) {
  if (value === '~') return homedir();
  if (value.startsWith('~/')) return join(homedir(), value.slice(2));
  return value;
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function resolveArgument(argument, bases) {
  const expanded = expandHome(String(argument));
  const candidates = isAbsolute(expanded)
    ? [expanded]
    : bases.map((base) => resolve(base.dir, expanded));
  const found = candidates.find((candidate) => {
    try {
      lstatSync(candidate);
      return true;
    } catch {
      return false;
    }
  });
  return { found: found ?? null, triedBases: candidates };
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function materialEntry(filePath, findings) {
  try {
    const bytes = readFileSync(filePath);
    return { path: filePath, sha256: sha256Hex(bytes), bytes: bytes.length, kind: 'file' };
  } catch (error) {
    findings.push(finding({
      code: 'MATERIAL_UNREADABLE',
      path: filePath,
      cause: error instanceof Error ? error.message : String(error),
      fix: 'make the material readable or remove it from the argument list',
    }));
    return null;
  }
}

// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function collectDirectory(directory, findings, addEntry) {
  const findingsBefore = findings.length;
  const entries = readdirSync(directory, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name));
  let fileCount = 0;
  for (const entry of entries) {
    const absolute = join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      findings.push(finding({
        code: 'MATERIAL_SYMLINK_REFUSED',
        path: absolute,
        cause: 'a directory material contains a symbolic link',
        fix: 'pass the target path explicitly instead of a symlink',
      }));
      continue;
    }
    if (entry.isDirectory()) {
      fileCount += collectDirectory(absolute, findings, addEntry);
      continue;
    }
    if (entry.isFile()) {
      addEntry(absolute);
      fileCount += 1;
      continue;
    }
    findings.push(finding({
      code: 'MATERIAL_UNSUPPORTED',
      path: absolute,
      cause: 'material is neither a regular file nor a directory',
      fix: 'pass a regular file or a directory of regular files',
    }));
  }
  if (fileCount === 0 && findings.length === findingsBefore) {
    findings.push(finding({
      code: 'MATERIAL_EMPTY_DIRECTORY',
      path: directory,
      cause: 'material directory holds no regular file',
      fix: 'pass a directory that contains at least one regular file',
    }));
  }
  return fileCount;
}

/**
 * Resolve material arguments into hashed entries.
 *
 * @param {{ materialArgs?: string[], bases?: Array<{name: string, dir: string}>,
 *   instructionText?: string|null }} [input]
 * @returns {{ ok: boolean, materials: object[], digest: string|null, findings: object[] }}
 */
export function resolveMaterials(input = {}) {
  const {
    materialArgs = [],
    bases = [],
    instructionText = null,
  } = input;
  const activeBases = bases.length > 0 ? bases : [{ name: 'invocation', dir: process.cwd() }];
  const argumentsToResolve = materialArgs.map((value) => String(value).trim()).filter((value) => value !== '');
  const hasInstruction = String(instructionText ?? '').trim() !== '';

  if (argumentsToResolve.length === 0) {
    if (hasInstruction) return { ok: true, materials: [], digest: null, findings: [] };
    return {
      ok: false,
      materials: [],
      digest: null,
      findings: [finding({
        code: 'MATERIAL_REQUIRED',
        cause: 'no material path and no free instruction',
        fix: 'pass at least one material file or directory, or supply a free instruction',
      })],
    };
  }

  const findings = [];
  const materials = [];
  const seen = new Set();
  const addEntry = (filePath) => {
    const absolute = resolve(filePath);
    if (seen.has(absolute)) return;
    seen.add(absolute);
    const entry = materialEntry(absolute, findings);
    if (entry) materials.push(entry);
  };

  for (const argument of argumentsToResolve) {
    const { found, triedBases } = resolveArgument(argument, activeBases);
    if (!found) {
      findings.push(finding({
        code: 'MATERIAL_NOT_FOUND',
        argument,
        cause: `${argument} does not exist under any material base`,
        fix: 'pass an existing file or directory',
        triedBases,
      }));
      continue;
    }
    const stat = lstatSync(found);
    if (stat.isSymbolicLink()) {
      findings.push(finding({
        code: 'MATERIAL_SYMLINK_REFUSED',
        argument,
        path: found,
        cause: 'the material path is a symbolic link',
        fix: 'pass the target path explicitly instead of a symlink',
      }));
      continue;
    }
    if (stat.isDirectory()) collectDirectory(found, findings, addEntry);
    else if (stat.isFile()) addEntry(found);
    else {
      findings.push(finding({
        code: 'MATERIAL_UNSUPPORTED',
        argument,
        path: found,
        cause: 'material is neither a regular file nor a directory',
        fix: 'pass a regular file or a directory of regular files',
      }));
    }
  }

  materials.sort((left, right) => left.path.localeCompare(right.path));
  if (findings.length > 0) return { ok: false, materials, digest: null, findings };
  return {
    ok: true,
    materials,
    digest: materials.length === 0
      ? null
      : sha256Hex(JSON.stringify(materials.map(({ path, sha256, bytes }) => ({ path, sha256, bytes })))),
    findings: [],
  };
}
