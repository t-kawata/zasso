#!/usr/bin/env node
/**
 * assist.mjs — read-only workspace assistance for any conver project.
 *
 * Every subcommand except decide and lessons is read-only. Findings are advisory
 * unless a future ticket promotes a detector to blocking. The default output is
 * concise Markdown; --json is for machine consumption.
 */

import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { findWorkspaceRoot } from './assist/lib/artifact-index.mjs';
import { buildBrief } from './assist/lib/brief.mjs';
import { buildDoctor } from './assist/lib/doctor.mjs';
import { buildEvidence } from './assist/lib/evidence.mjs';
import { buildImpact } from './assist/lib/impact.mjs';
import { buildNextActions } from './assist/lib/next.mjs';
import { buildParallelPlan } from './assist/lib/parallel.mjs';
import { buildReadPlan } from './assist/lib/read-plan.mjs';
import { buildReviewBrief } from './assist/lib/review-brief.mjs';
import { buildTestMatrix } from './assist/lib/test-matrix.mjs';
import { classifyFailure } from './assist/lib/triage.mjs';
import { appendDecision } from './assist/lib/decision-ledger.mjs';
import { appendLesson } from './assist/lib/lessons.mjs';
import { findTicket, readTickets } from './assist/lib/ticket-store.mjs';
import { renderBrief, renderDoctor, renderFindings, renderList } from './assist/lib/render.mjs';
import {
  GUARD_MODES,
  resolveGuardMode,
  runStageContract,
} from './assist/lib/cycle-contract.mjs';
import {
  applyRepair,
  rankCuts,
  readCycleReport,
  recordRepairDecision,
} from './assist/lib/cycle-repair.mjs';

const EXIT_OK = 0;
const EXIT_TOOL_FAILURE = 2;

/** Split a comma-separated flag into a trimmed list. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function splitList(value) {
  return typeof value === 'string'
    ? value.split(',').map((entry) => entry.trim()).filter(Boolean)
    : [];
}

/** Parse the subcommand and the small flag vocabulary this CLI accepts. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function parseArgv(argv) {
  const [subcommand, ...rest] = argv;
  const flags = { full: false, json: false, write: false };
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (token === '--full') {
      flags.full = true;
      continue;
    }
    if (token === '--json') {
      flags.json = true;
      continue;
    }
    if (token === '--write') {
      flags.write = true;
      continue;
    }
    if (!token.startsWith('--')) continue;
    const separator = token.indexOf('=');
    if (separator >= 0) {
      flags[token.slice(2, separator)] = token.slice(separator + 1);
      continue;
    }
    const key = token.slice(2);
    const next = rest[index + 1];
    if (next !== undefined && !next.startsWith('--')) {
      flags[key] = next;
      index += 1;
    } else {
      flags[key] = true;
    }
  }
  return { subcommand, flags };
}

/** Return a successful result with a model and its Markdown view. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function ok(model, markdown) {
  return { exitCode: EXIT_OK, model, markdown, stdout: markdown, stderr: '' };
}

/** Return a tool failure. The caller writes the message; no stack is exposed. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function fail(message) {
  return { exitCode: EXIT_TOOL_FAILURE, model: null, markdown: '', stdout: '', stderr: message };
}

/** Resolve a relative write target against the workspace root. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function resolveTarget(root, target) {
  return isAbsolute(target) ? target : join(root, target);
}

/** Dispatch one parsed subcommand. */
// [::TICKET::] PX-505, PX-506 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-505|PX-506)' --for-spec --no-implementation-order`.
function dispatch(subcommand, flags, root) {
  switch (subcommand) {
    case 'brief': {
      const model = buildBrief({ workspaceRoot: root, ticketKey: flags.ticket ?? null });
      return ok(model, renderBrief(model, { full: flags.full }));
    }
    case 'doctor': {
      const model = buildDoctor({ workspaceRoot: root });
      return ok(model, renderDoctor(model, { full: flags.full }));
    }
    case 'next': {
      const model = buildNextActions({ workspaceRoot: root });
      const rows = model.actions.map((action) => `${action.command} — ${action.why}`);
      return ok(model, renderList('Next', rows, { full: flags.full }));
    }
    case 'triage': {
      const model = classifyFailure(flags.error ?? '');
      const rows = [
        `Class: ${model.classification}`,
        `Confidence: ${model.confidence}`,
        `Why: ${model.why}`,
        `Next: ${model.next}`,
      ];
      return ok(model, renderList('Triage', rows, { full: flags.full }));
    }
    case 'evidence': {
      const items = buildEvidence({ workspaceRoot: root, ticketKey: flags.ticket ?? null });
      const rows = items.map((item) => `${item.file}:${item.line} — ${item.why}`);
      return ok({ items }, renderList('Evidence', rows, { full: flags.full }));
    }
    case 'read-plan': {
      const model = buildReadPlan({ workspaceRoot: root, ticketKey: flags.ticket ?? null });
      const rows = model.files.map((file) => `${file.file} (~${file.tokens} tokens) — ${file.why}`);
      rows.push(`Total: ~${model.totalTokens} tokens`);
      return ok(model, renderList('Read plan', rows, { full: flags.full }));
    }
    case 'test-matrix': {
      const loaded = readTickets(root);
      const selected = loaded.ok && typeof flags.ticket === 'string'
        ? findTicket(loaded.document, flags.ticket)
        : null;
      const model = buildTestMatrix({ ticket: selected?.ticket ?? null });
      return ok(model, renderList('Test matrix', model.rows, { full: flags.full }));
    }
    case 'impact': {
      const model = buildImpact({ workspaceRoot: root, ticketKey: flags.ticket ?? null });
      const rows = [
        `Changed: ${model.changedFiles.join(', ') || 'none'}`,
        `Affected: ${model.affectedTickets.join(', ') || 'none'}`,
        `Tests: ${model.recommendedTests.join(', ') || 'none'}`,
      ];
      const findings = renderFindings(model.findings, { full: flags.full });
      return ok(model, `${renderList('Impact', rows, { full: flags.full })}${findings.length > 0 ? `\n${findings}` : ''}`);
    }
    case 'parallel': {
      const model = buildParallelPlan({ workspaceRoot: root });
      const rows = [
        `Independent: ${model.independent.join(', ') || 'none'}`,
        `Conflicts: ${model.conflicts.map((conflict) => conflict.tickets.join('+')).join(', ') || 'none'}`,
      ];
      const findings = renderFindings(model.findings, { full: flags.full });
      return ok(model, `${renderList('Parallel', rows, { full: flags.full })}${findings.length > 0 ? `\n${findings}` : ''}`);
    }
    case 'review-brief': {
      const model = buildReviewBrief({ workspaceRoot: root });
      const rows = [
        `Changed: ${model.changedFiles.length}`,
        `Tests: ${model.testFiles.map((file) => `${file.file} (${file.verifies} @verifies, ${file.assertions} asserts)`).join(', ') || 'none'}`,
        `Risk: ${model.riskHotspots.join(', ') || 'none'}`,
      ];
      const findings = renderFindings(model.findings, { full: flags.full });
      return ok(model, `${renderList('Review brief', rows, { full: flags.full })}${findings.length > 0 ? `\n${findings}` : ''}`);
    }
    case 'decide': {
      if (flags.write !== true || typeof flags.target !== 'string') {
        return fail('assist: decide requires --write and --target');
      }
      const record = {
        context: flags.context ?? '',
        options: splitList(flags.options),
        chosen: flags.chosen ?? '',
        rationale: flags.rationale ?? '',
        evidence: splitList(flags.evidence),
      };
      const target = resolveTarget(root, flags.target);
      appendDecision(target, record);
      return ok(record, `Decision appended to ${target}`);
    }
    case 'lessons': {
      if (flags.write !== true || typeof flags.target !== 'string') {
        return fail('assist: lessons requires --write and --target');
      }
      const lesson = { topic: flags.topic ?? '', lesson: flags.lesson ?? '' };
      const target = resolveTarget(root, flags.target);
      appendLesson(target, lesson);
      return ok(lesson, `Lesson appended to ${target}`);
    }
    case 'cycle': {
      if (typeof flags.stage !== 'string') return fail('assist: cycle requires --stage');
      const mode = typeof flags.mode === 'string' ? flags.mode : resolveGuardMode();
      const result = runStageContract({
        workspaceRoot: root,
        stage: flags.stage,
        packageId: typeof flags.package === 'string' ? flags.package : null,
        mode,
        writeReport: true,
      });
      const rows = [
        `Stage: ${result.stage}`,
        `Mode: ${result.mode}`,
        `Verdict: ${result.verdict}`,
        `Digest: ${result.cycleVerdict?.digest ?? 'none'}`,
      ];
      const findings = renderFindings(result.findings, { full: flags.full });
      const blocked = mode === GUARD_MODES.ENFORCE && result.verdict === 'blocked';
      return {
        exitCode: blocked ? EXIT_TOOL_FAILURE : EXIT_OK,
        model: result,
        markdown: `${renderList('Cycle contract', rows, { full: flags.full })}${findings.length > 0 ? `\n${findings}` : ''}`,
        stdout: `${renderList('Cycle contract', rows, { full: flags.full })}${findings.length > 0 ? `\n${findings}` : ''}`,
        stderr: blocked ? 'assist: the cycle guard blocked the stage' : '',
      };
    }
    case 'repair-cycle': {
      if (flags.write !== true) return fail('assist: repair-cycle requires --write');
      const report = readCycleReport(root);
      if (report === null) return fail('assist: no CYCLE-REPORT.json to repair');
      const cuts = rankCuts(report);
      const index = Number(flags['cut-index'] ?? 0);
      const cut = cuts[index];
      if (cut === undefined) return fail(`assist: cut index ${index} does not exist`);
      const decision = {
        cut,
        chosenBy: typeof flags['chosen-by'] === 'string' ? flags['chosen-by'] : 'AI',
        rationale: typeof flags.rationale === 'string' ? flags.rationale : '',
      };
      recordRepairDecision({ workspaceRoot: root, decision });
      const dryRun = flags.apply !== true;
      const applied = applyRepair({ workspaceRoot: root, decision, dryRun });
      const rows = [
        `Cut: ${cut.remove.map((edge) => `${edge.from}->${edge.to}`).join(', ')}`,
        `Writer: ${applied.writer}`,
        `Applied: ${applied.applied}`,
        ...applied.commands.map((command) => `Command: ${command}`),
      ];
      return ok({ decision, applied }, renderList('Repair cycle', rows, { full: flags.full }));
    }
    default:
      return fail(`assist: unknown subcommand ${subcommand}`);
  }
}

/** Run one assist invocation without writing to process streams. */
export function runAssist(argv, io = {}) {
  const { subcommand, flags } = parseArgv(argv);
  if (subcommand === undefined) return fail('assist: subcommand is required');
  const workspace = typeof flags.workspace === 'string'
    ? flags.workspace
    : (io.cwd ?? process.cwd());
  const root = findWorkspaceRoot(workspace);
  if (root === null) return fail(`assist: no conver workspace found from ${workspace}`);

  try {
    const result = dispatch(subcommand, flags, root);
    if (flags.json === true && result.exitCode === EXIT_OK) {
      return {
        ...result,
        stdout: JSON.stringify({ subcommand, model: result.model }, null, 2),
      };
    }
    return result;
  } catch (error) {
    return fail(`assist: ${error.message}`);
  }
}

/** CLI entry point. */
export function main(argv = process.argv.slice(2)) {
  const result = runAssist(argv);
  if (result.stdout.length > 0) process.stdout.write(`${result.stdout}\n`);
  if (result.stderr.length > 0) process.stderr.write(`${result.stderr}\n`);
  process.exitCode = result.exitCode;
  return result.exitCode;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
