// Repair is a recorded choice followed by the existing pipeline writers.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

export const CYCLE_REPAIR = 'CYCLE-REPAIR.json';
export const CYCLE_REPORT = 'CYCLE-REPORT.json';

/** Read the cycle report, or null. */
export function readCycleReport(workspaceRoot) {
  const path = join(workspaceRoot, CYCLE_REPORT);
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

/** Rank cuts by the number of removed edges. */
export function rankCuts(report) {
  return [...(report?.cuts ?? [])].sort((left, right) => left.remove.length - right.remove.length);
}

/** Append one repair decision to CYCLE-REPAIR.json. */
export function recordRepairDecision({ workspaceRoot, decision }) {
  if (decision === null || typeof decision !== 'object' || !Array.isArray(decision.cut?.remove)) {
    throw new Error('repair decision requires a cut with a remove array');
  }
  const path = join(workspaceRoot, CYCLE_REPAIR);
  let store = { decisions: [] };
  if (existsSync(path)) {
    try {
      const parsed = JSON.parse(readFileSync(path, 'utf8'));
      store = Array.isArray(parsed.decisions) ? parsed : { decisions: [] };
    } catch {
      store = { decisions: [] };
    }
  }
  store.decisions.push({
    cut: decision.cut,
    chosenBy: decision.chosenBy ?? 'AI',
    rationale: decision.rationale ?? '',
    at: new Date().toISOString(),
  });
  writeFileSync(path, `${JSON.stringify(store, null, 2)}\n`, 'utf8');
  return store;
}

/** The existing writers a repair must use, in order. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function repairInvocations(workspaceRoot) {
  const ticketsPath = join(workspaceRoot, 'Tickets.json');
  const ticketScript = (name) => join(workspaceRoot, '.claude', 'scripts', 'tickets', name);
  return [
    { script: ticketScript('split-evolve.js'), args: [`--tickets=${ticketsPath}`, '--apply'] },
    { script: ticketScript('condense-tickets.js'), args: [`--tickets=${ticketsPath}`, '--apply'] },
  ];
}

/** The commands a dry repair reports, one per writer. */
// [::TICKET::] PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-506)' --for-spec --no-implementation-order`.
function repairCommands(invocations) {
  return invocations.map(({ script, args }) => `node "${script}" ${args.join(' ')}`);
}

/** Apply a recorded repair through split-evolve and condense. */
export function applyRepair({ workspaceRoot, decision, dryRun = true }) {
  if (decision === null || typeof decision !== 'object' || !Array.isArray(decision.cut?.remove)) {
    throw new Error('repair decision requires a cut with a remove array');
  }
  const invocations = repairInvocations(workspaceRoot);
  const commands = repairCommands(invocations);
  if (dryRun) {
    return { writer: 'split-evolve', commands, applied: false, results: [] };
  }

  const results = [];
  for (let index = 0; index < invocations.length; index += 1) {
    const invocation = invocations[index];
    const result = spawnSync(process.execPath, [invocation.script, ...invocation.args], {
      cwd: workspaceRoot,
      encoding: 'utf8',
    });
    results.push({ command: commands[index], status: result.status, stderr: result.stderr });
    if (result.status !== 0) {
      return { writer: 'split-evolve', commands, applied: false, results };
    }
  }
  return { writer: 'split-evolve', commands, applied: true, results };
}
