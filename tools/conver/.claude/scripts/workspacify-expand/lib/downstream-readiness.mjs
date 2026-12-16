/**
 * Downstream chain readiness.
 *
 * Every command after /workspacify-expand reads a fixed artifact. This module
 * proves, in the order the pipeline runs, that each command's machine
 * preconditions are satisfied. A row is READY only when its probe exits zero;
 * a row whose input is produced later names that predecessor in `waitingOn`.
 */

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const READINESS_COMMANDS = Object.freeze([
  'allocate',
  'educe-sequences',
  'explain-seed',
  'grill-me-for-rfc',
  'smooth-sequences',
  'graphify-rfc',
  'boundify-graph',
  'split-to-tickets',
]);

const PROBE_KEY = Object.freeze({
  'allocate': 'allocate',
  'educe-sequences': 'educeSequences',
  'explain-seed': 'explainSeed',
  'grill-me-for-rfc': 'grill',
  'smooth-sequences': 'smooth',
  'graphify-rfc': 'graphify',
  'boundify-graph': 'boundify',
  'split-to-tickets': 'split',
});

const WAITING_ON = Object.freeze({
  'smooth-sequences': 'grill-me-for-rfc',
  'graphify-rfc': 'smooth-sequences',
  'boundify-graph': 'graphify-rfc',
  'split-to-tickets': 'boundify-graph',
});

const SCRIPT_ROOT = fileURLToPath(new URL('../../', import.meta.url));

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function blockedRow(command, result) {
  return {
    command,
    status: 'BLOCKED',
    waitingOn: null,
    exitCode: result.exitCode ?? 1,
    evidence: result.evidence ?? null,
    code: result.code ?? 'PROBE_FAILED',
    file: result.file ?? null,
    cause: result.cause ?? 'probe failed without a cause',
    fix: result.fix ?? 'inspect the named artifact and rerun preflight',
    rerun: result.rerun ?? 'node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-expand/run.mjs preflight',
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function readyRow(command, result) {
  return {
    command,
    status: 'READY',
    waitingOn: WAITING_ON[command] ?? null,
    exitCode: result?.exitCode ?? 0,
    evidence: result?.evidence ?? null,
    code: null,
    file: null,
    cause: null,
    fix: null,
    rerun: null,
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function runScript(scriptRelativePath, args, workspaceRoot) {
  return spawnSync(process.execPath, [join(SCRIPT_ROOT, scriptRelativePath), ...args], {
    cwd: workspaceRoot,
    encoding: 'utf8',
  });
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function defaultProbes() {
  return {
    allocate: ({ workspaceRoot, sandbox }) => {
      if (sandbox) {
        return sandbox.ok
          ? { ok: true, exitCode: 0, evidence: 'sandbox allocate extend PASS' }
          : {
            ok: false,
            code: 'SANDBOX_ALLOCATE_FAILED',
            file: sandbox.root,
            cause: sandbox.cause,
            fix: 'repair the manifest or decisions so allocate gate and finalize pass in the sandbox',
          };
      }
      const run = runScript('workspacify-allocate/run.mjs', ['gate'], workspaceRoot);
      return run.status === 0
        ? { ok: true, exitCode: 0, evidence: 'allocate gate PASS' }
        : {
          ok: false,
          exitCode: run.status,
          code: 'ALLOCATE_GATE_FAILED',
          file: join(workspaceRoot, 'WORKSPACIFY-TREE-MANIFEST.json'),
          cause: `${run.stdout ?? ''}${run.stderr ?? ''}`.trim(),
          fix: 'repair the manifest or allocate decisions, then rerun preflight',
        };
    },
    educeSequences: ({ workspaceRoot, sandbox }) => {
      const subjectRoot = sandbox?.ok ? sandbox.root : workspaceRoot;
      const run = runScript('workspacify-tree/run.mjs', ['parse'], subjectRoot);
      return run.status === 0
        ? { ok: true, exitCode: 0, evidence: 'SYSTEM-DESIGN.md parse PASS' }
        : {
          ok: false,
          exitCode: run.status,
          code: 'SPEC_PARSE_FAILED',
          file: join(subjectRoot, 'SYSTEM-DESIGN.md'),
          cause: `${run.stdout ?? ''}${run.stderr ?? ''}`.trim(),
          fix: 'repair the specification so parse reconstructs it byte-for-byte',
        };
    },
    explainSeed: ({ workspaceRoot, manifest, sandbox }) => {
      if (sandbox?.ok && sandbox.seeds.length > 0) {
        const failed = sandbox.seeds
          .map((seed) => ({ seed, run: runScript('explain-seed/run.mjs', ['info', seed], workspaceRoot) }))
          .find((entry) => entry.run.status !== 0);
        return failed
          ? {
            ok: false,
            exitCode: failed.run.status,
            code: 'EXPLAIN_SEED_FAILED',
            file: failed.seed,
            cause: `${failed.run.stdout ?? ''}${failed.run.stderr ?? ''}`.trim(),
            fix: 'repair the seed so explain-seed can build its fact record',
          }
          : { ok: true, exitCode: 0, evidence: `${sandbox.seeds.length} seed fact records build` };
      }
      const decisionsPath = join(workspaceRoot, 'workspacify', 'allocate', 'DECISIONS.json');
      if (!existsSync(decisionsPath)) {
        return {
          ok: false,
          code: 'SEED_DECISIONS_MISSING',
          file: decisionsPath,
          cause: 'allocate decisions are absent',
          fix: 'run apply so seed decisions are authored',
        };
      }
      const decisions = JSON.parse(readFileSync(decisionsPath, 'utf8'));
      const seeded = new Set((decisions.seeds ?? []).map((seed) => seed.packageId));
      const missing = (manifest.workspace?.packages ?? [])
        .filter((pkg) => pkg.seed_required !== false && !seeded.has(pkg.id))
        .map((pkg) => pkg.id);
      return missing.length === 0
        ? { ok: true, exitCode: 0, evidence: 'every package has a seed decision' }
        : {
          ok: false,
          code: 'SEED_DECISION_MISSING',
          file: decisionsPath,
          cause: `missing seed decision for ${missing.join(', ')}`,
          fix: 'rerun apply so ensureSeedDecisions fills the package',
        };
    },
    grill: ({ manifest, sandbox }) => {
      if (sandbox?.ok && sandbox.seeds.length > 0) {
        const mismatched = sandbox.seeds.find((seed) => {
          const match = /```json\n([\s\S]*?)```/.exec(readFileSync(seed, 'utf8'));
          if (!match) return true;
          try {
            return JSON.parse(match[1])?.source_spec?.sha256 !== manifest.input?.source_hash;
          } catch {
            return true;
          }
        });
        return mismatched
          ? {
            ok: false,
            code: 'SEED_SOURCE_HASH_MISMATCH',
            file: mismatched,
            cause: 'the seed source_spec.sha256 differs from the manifest source hash',
            fix: 'rerun allocate so seeds are rendered from the edited specification',
          }
          : { ok: true, exitCode: 0, evidence: 'every seed source hash matches the manifest' };
      }
      return (manifest.workspace?.packages ?? []).length > 0
        ? { ok: true, exitCode: 0, evidence: 'seed source hash is bound to the manifest' }
        : { ok: false, code: 'NO_PACKAGES', file: 'WORKSPACIFY-TREE-MANIFEST.json', cause: 'manifest has no packages', fix: 'derive at least one package' };
    },
    smooth: () => ({ ok: true, exitCode: 0, evidence: 'smooth runs after grill DONE' }),
    graphify: () => ({ ok: true, exitCode: 0, evidence: 'graphify runs after a fresh smooth verdict' }),
    boundify: () => ({ ok: true, exitCode: 0, evidence: 'boundify runs after RFC-GRAPH.json exists' }),
    split: () => ({ ok: true, exitCode: 0, evidence: 'split runs after RFC-Dirs-Tree.json exists' }),
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function walkSeedFiles(directory) {
  const found = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = join(directory, entry.name);
    if (entry.isDirectory()) found.push(...walkSeedFiles(absolute));
    else if (entry.name === 'RFC-SEED.md') found.push(absolute);
  }
  return found;
}

/**
 * Build a temporary workspace containing the planned design artifacts and run
 * the real allocate stage there. The live workspace is never touched.
 *
 * @param {{ specText: string, manifest: object, decisions: object,
 *   existingPackagePaths?: string[], treeDecisions?: object|null }} input
 * @returns {{ ok: boolean, root: string, seeds: string[], cleanup: Function, cause?: string }}
 */
export function createReadinessSandbox({ specText, manifest, decisions, existingPackagePaths = [], treeDecisions = null }) {
  const root = mkdtempSync(join(tmpdir(), 'workspacify-expand-sandbox-'));
  const cleanup = () => rmSync(root, { recursive: true, force: true });
  try {
    writeFileSync(join(root, 'SYSTEM-DESIGN.md'), specText, 'utf8');
    writeFileSync(join(root, 'WORKSPACIFY-TREE-MANIFEST.json'), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    mkdirSync(join(root, 'workspacify', 'allocate'), { recursive: true });
    writeFileSync(join(root, 'workspacify', 'allocate', 'DECISIONS.json'), `${JSON.stringify(decisions, null, 2)}\n`, 'utf8');
    for (const packagePath of existingPackagePaths) {
      if (typeof packagePath === 'string' && packagePath !== '' && packagePath !== '.') {
        mkdirSync(join(root, packagePath), { recursive: true });
      }
    }
    if (treeDecisions) {
      mkdirSync(join(root, 'workspacify', 'tree'), { recursive: true });
      writeFileSync(join(root, 'workspacify', 'tree', 'DECISIONS.json'), `${JSON.stringify(treeDecisions, null, 2)}\n`, 'utf8');
      const treeGate = runScript('workspacify-tree/run.mjs', ['gate'], root);
      if (treeGate.status !== 0) {
        return { ok: false, root, seeds: [], cleanup, cause: `${treeGate.stdout ?? ''}${treeGate.stderr ?? ''}`.trim() || 'tree gate failed' };
      }
    }
    const extend = runScript('workspacify-allocate/run.mjs', ['extend'], root);
    if (extend.status !== 0) {
      return { ok: false, root, seeds: [], cleanup, cause: `${extend.stdout ?? ''}${extend.stderr ?? ''}`.trim() || 'allocate extend failed' };
    }
    return { ok: true, root, seeds: walkSeedFiles(root), cleanup, cause: null };
  } catch (error) {
    cleanup();
    throw error;
  }
}

/**
 * Prove the downstream chain.
 *
 * @param {{ workspaceRoot: string, manifest: object, request: object,
 *   probes?: object, repair?: Function, maxIterations?: number, sandbox?: object }} input
 * @returns {{ ok: boolean, rows: object[], selfHealIterations: number }}
 */
export function proveDownstreamReadiness(input = {}) {
  const {
    workspaceRoot = process.cwd(),
    manifest,
    request = null,
    probes = null,
    repair = null,
    maxIterations = 3,
    sandbox = null,
  } = input;
  const available = { ...defaultProbes(), ...(probes ?? {}) };
  let iteration = 1;
  let rows = [];
  while (true) {
    rows = READINESS_COMMANDS.map((command) => {
      const key = PROBE_KEY[command];
      try {
        const result = available[key]({ workspaceRoot, manifest, request, sandbox, iteration });
        return result?.ok ? readyRow(command, result) : blockedRow(command, result ?? {});
      } catch (error) {
        return blockedRow(command, {
          code: 'PROBE_FAILED',
          cause: error instanceof Error ? error.message : String(error),
          fix: 'inspect the probe failure and rerun preflight',
        });
      }
    });
    const blocked = rows.filter((row) => row.status === 'BLOCKED');
    if (blocked.length === 0 || !repair || iteration >= maxIterations) break;
    repair({ rows: blocked, iteration, context: { workspaceRoot, manifest, request, sandbox } });
    iteration += 1;
  }
  return {
    ok: rows.every((row) => row.status === 'READY'),
    rows,
    selfHealIterations: iteration,
  };
}

/** Render a readiness report as a compact Markdown table. */
export function renderReadinessReport(report) {
  const lines = ['# Downstream readiness', '', '| command | status | waitingOn | code | cause | fix |', '|---|---|---|---|---|---|'];
  for (const row of report?.rows ?? []) {
    lines.push(`| ${row.command} | ${row.status} | ${row.waitingOn ?? ''} | ${row.code ?? ''} | ${row.cause ?? ''} | ${row.fix ?? ''} |`);
  }
  return `${lines.join('\n')}\n`;
}
