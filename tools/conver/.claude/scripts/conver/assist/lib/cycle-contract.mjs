// One cycle contract for every stage. The contract reads a graph, asks the PX-505
// kernel, and returns a verdict that a downstream stage can trust.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { buildStageGraph } from './cycle-adapters.mjs';
import {
  CUT_LIMIT,
  findCyclePaths,
  findStronglyConnectedComponents,
  rankMinimalCuts,
} from './cycle-kernel.mjs';

export const CYCLE_REPORT = 'CYCLE-REPORT.json';
export const GUARD_MODES = Object.freeze({ OFF: 'off', SHADOW: 'shadow', ENFORCE: 'enforce' });
const MODE_VALUES = new Set(Object.values(GUARD_MODES));
const STALE_VERDICT_CODES = new Set(['STALE_CYCLE_VERDICT', 'UNRESOLVED_CYCLE', 'CYCLE_REPORT_BLOCKED']);

/** Resolve the guard mode: explicit flag, then environment, then off. */
export function resolveGuardMode({ env = process.env, flag = null } = {}) {
  if (typeof flag === 'string' && MODE_VALUES.has(flag)) return flag;
  const fromEnv = env?.CONVER_CYCLE_GUARD;
  if (typeof fromEnv === 'string' && MODE_VALUES.has(fromEnv)) return fromEnv;
  return GUARD_MODES.OFF;
}

/** A stable digest over the graph, components, cuts, and verdict. */
export function cycleDigest({ graph, components, cuts, verdict }) {
  const payload = {
    nodes: [...(graph?.nodes ?? [])].sort(),
    edges: [...(graph?.edges ?? [])]
      .map((edge) => `${edge.from}\u0000${edge.to}\u0000${edge.kind ?? ''}`)
      .sort(),
    components: (components ?? []).map((component) => ({
      id: component.id,
      nodes: [...component.nodes].sort(),
      size: component.size,
    })),
    cuts: (cuts ?? []).map((cut) => cut.remove.map((edge) => `${edge.from}\u0000${edge.to}\u0000${edge.kind ?? ''}`).sort()),
    verdict,
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

/** Read the recorded verdict, or null. */
export function readCycleVerdict(workspaceRoot) {
  const path = join(workspaceRoot, CYCLE_REPORT);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8')).cycleVerdict ?? null;
  } catch {
    return null;
  }
}

/** A cycle blocked the stage. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function blockedFinding(stage, mode, cuts, cycles) {
  return {
    code: 'CYCLE_REPORT_BLOCKED',
    severity: mode === GUARD_MODES.ENFORCE ? 'blocking' : 'advisory',
    subject: stage,
    why: `the ${stage} graph contains a non-trivial strongly connected component`,
    fix: 'choose one ranked cut, apply it through split-evolve and condense, then re-run the stage',
    options: (cuts ?? []).slice(0, CUT_LIMIT).map((cut) => cut.remove.map((edge) => `${edge.from}->${edge.to}`).join(', ')),
    evidence: (cycles ?? []).map((cycle) => cycle.join(' -> ')),
    recheck: 'the stage graph has no non-trivial component',
  };
}

/** An upstream verdict is unresolved or stale. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function closureFinding(code, subject, why, fix) {
  return {
    code,
    severity: 'blocking',
    subject,
    why,
    fix,
    options: [],
    evidence: [],
    recheck: 'the downstream stage accepts a fresh acyclic verdict',
  };
}

/** Write the report only when its bytes change. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function writeReportIfChanged(workspaceRoot, report) {
  const path = join(workspaceRoot, CYCLE_REPORT);
  const content = `${JSON.stringify(report, null, 2)}\n`;
  if (existsSync(path) && readFileSync(path, 'utf8') === content) return path;
  writeFileSync(path, content, 'utf8');
  return path;
}

/**
 * Run one stage contract.
 *
 * Off returns skipped and writes nothing. Shadow records the verdict and never
 * changes the caller's exit code. Enforce returns blocked when the graph is cyclic
 * or an upstream verdict is unresolved.
 */
export function runStageContract(options = {}) {
  const {
    workspaceRoot,
    stage,
    packageId = null,
    mode = GUARD_MODES.OFF,
    writeReport = false,
    upstreamVerdict = null,
  } = options;
  const resolvedMode = MODE_VALUES.has(mode) ? mode : GUARD_MODES.OFF;
  if (resolvedMode === GUARD_MODES.OFF) {
    return {
      mode: GUARD_MODES.OFF,
      stage,
      verdict: 'skipped',
      graph: { nodes: [], edges: [] },
      components: [],
      cycles: [],
      cuts: [],
      cycleVerdict: null,
      findings: [],
      reportPath: null,
    };
  }

  const graphResult = buildStageGraph(stage, { workspaceRoot, packageId });
  if (graphResult.finding !== undefined) {
    return {
      mode: resolvedMode,
      stage,
      verdict: 'error',
      graph: { nodes: [], edges: [] },
      components: [],
      cycles: [],
      cuts: [],
      cycleVerdict: null,
      findings: [graphResult.finding],
      reportPath: null,
    };
  }

  const graph = { nodes: graphResult.nodes ?? [], edges: graphResult.edges ?? [] };
  let components = [];
  let cycles = [];
  let cuts = [];
  let verdict = 'acyclic';

  if (graphResult.source === 'upstream-verdict') {
    const upstream = graphResult.upstreamVerdict ?? null;
    if (upstream === null) {
      verdict = 'skipped';
    } else {
      verdict = upstream.verdict === 'acyclic' ? 'acyclic' : 'blocked';
      if (verdict === 'blocked') {
        cuts = upstream.cuts ?? [];
        cycles = upstream.cycles ?? [];
      }
    }
  } else {
    components = findStronglyConnectedComponents(graph).components;
    cycles = findCyclePaths(graph);
    cuts = rankMinimalCuts(graph);
    verdict = components.some((component) => component.size > 1) || cycles.length > 0
      ? 'blocked'
      : 'acyclic';
  }

  const findings = [];
  if (verdict === 'blocked') findings.push(blockedFinding(stage, resolvedMode, cuts, cycles));

  if (upstreamVerdict !== null && upstreamVerdict !== undefined) {
    if (upstreamVerdict.verdict !== 'acyclic') {
      findings.push(closureFinding('UNRESOLVED_CYCLE', stage, 'the upstream verdict is not acyclic', 'resolve the upstream cycle before this stage'));
      verdict = resolvedMode === GUARD_MODES.ENFORCE ? 'blocked' : verdict;
    }
    if (typeof upstreamVerdict.digest === 'string' && upstreamVerdict.digest !== cycleDigest({
      graph,
      components,
      cuts,
      verdict,
    })) {
      findings.push(closureFinding('STALE_CYCLE_VERDICT', stage, 'the upstream digest does not match the current graph', 're-run the upstream stage and use its new verdict'));
      verdict = resolvedMode === GUARD_MODES.ENFORCE ? 'blocked' : verdict;
    }
  }

  const cycleVerdict = {
    stage,
    mode: resolvedMode,
    verdict,
    digest: cycleDigest({ graph, components, cuts, verdict }),
  };
  const report = {
    version: 1,
    stage,
    mode: resolvedMode,
    verdict,
    graph,
    components,
    cycles,
    cuts,
    cycleVerdict,
    findings,
  };
  const reportPath = writeReport && resolvedMode !== GUARD_MODES.OFF
    ? writeReportIfChanged(workspaceRoot, report)
    : null;

  return {
    mode: resolvedMode,
    stage,
    verdict,
    graph,
    components,
    cycles,
    cuts,
    cycleVerdict,
    findings,
    reportPath,
  };
}

export { STALE_VERDICT_CODES };
