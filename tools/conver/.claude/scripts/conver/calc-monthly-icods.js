#!/usr/bin/env node
// Monthly ICOD totals for a workspace. The aggregation, price table, peak rule
// and display rounding are shared with draw-progress-gif so both views agree.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { WorkspaceError } from './progress-gif/parse.js';
import {
  aggregateUsage,
  dailySeries,
  expandHome,
} from './progress-gif/usage.js';
import { CACHE_FILE_NAME } from './progress-gif/usage-cache.js';
import { displayDateKey } from './progress-gif/loop.js';
import {
  buildMonthlyUsageRows,
  enumerateMonths,
  formatMonthlyIcodTable,
  resolveDefaultMonthRange,
} from './progress-gif/icod.js';

const HELP_TEXT = `Usage: node calc-monthly-icods.js -t <workspace> [--from YYYY-MM] [--to YYYY-MM]

Options:
  -t, --target <path>   Workspace whose Claude Code logs are aggregated (required)
      --from <YYYY-MM>  First month to display (default: five months before the current month)
      --to <YYYY-MM>    Last month to display (default: the current month)
  -h, --help            Show this help

The report prints one table per model, then a TOTAL table. Each table reports
monthly ICOD totals: cache-miss input, cache-hit input and output tokens in
millions, plus USD. All values use the same ceiling rounding as the
draw-progress-gif title bar. The usage cache is
<target>/progress-gif/snapshots/usage-cache.json, read and written like a normal
GIF run.
Exit codes: 0 success, 2 invalid input or missing logs, 3 unexpected failure.
`;

const CACHE_DIRECTORY = path.join('progress-gif', 'snapshots');
const MONTH_KEY_LENGTH = 7;
const EXIT_INVALID_INPUT = 2;
const EXIT_UNEXPECTED_FAILURE = 3;
const WARNING_COLOR = '\u001b[33m';
const RESET_COLOR = '\u001b[0m';
// formatMonthlyIcodTable always emits the title, target, range and one blank
// line before the box. The section renderer reuses that table body, so this
// count pins the boundary instead of duplicating the table drawing code.
const TABLE_HEADER_LINE_COUNT = 4;
const MODEL_SECTION_PREFIX = '⚫︎ ';
const TOTAL_SECTION_LABEL = 'TOTAL';
const UNKNOWN_MODEL_LABEL = 'unknown';
// Claude Code writes this model value for system-generated messages, not model
// calls. It can never carry usage, so a per-model table for it is permanent
// noise; the group still stays in the aggregation and contributes zero to TOTAL.
const SYNTHETIC_MODEL_NAME = '<synthetic>';

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
function requireMonth(value, flag) {
  try {
    enumerateMonths(value, value);
  } catch {
    throw new WorkspaceError(`${flag} must be YYYY-MM: ${value}`, EXIT_INVALID_INPUT, 'Example: --from 2026-01');
  }
  return value;
}

/** Parse the CLI contract, resolving one missing bound from the six-month default. */
export function parseArgs(argv = process.argv.slice(2), now = new Date()) {
  const options = { target: null, from: null, to: null, help: false };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '-h' || argument === '--help') {
      options.help = true;
      continue;
    }
    if (argument === '-t' || argument === '--target') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new WorkspaceError(`${argument} requires a value`, EXIT_INVALID_INPUT, 'Pass an existing workspace directory with -t.');
      }
      options.target = value;
      index += 1;
      continue;
    }
    if (argument.startsWith('--target=')) {
      options.target = argument.slice('--target='.length);
      continue;
    }
    if (argument === '--from' || argument === '--to') {
      const value = argv[index + 1];
      if (value === undefined) {
        throw new WorkspaceError(`${argument} requires a value`, EXIT_INVALID_INPUT, 'Pass a YYYY-MM month.');
      }
      if (argument === '--from') options.from = requireMonth(value, '--from');
      else options.to = requireMonth(value, '--to');
      index += 1;
      continue;
    }
    if (argument.startsWith('--from=')) {
      options.from = requireMonth(argument.slice('--from='.length), '--from');
      continue;
    }
    if (argument.startsWith('--to=')) {
      options.to = requireMonth(argument.slice('--to='.length), '--to');
      continue;
    }
    throw new WorkspaceError(`unknown argument: ${argument}`, EXIT_INVALID_INPUT, 'Run with --help to see the supported options.');
  }
  if (options.help) return { target: options.target, range: null, help: true };
  const defaults = resolveDefaultMonthRange(now);
  const range = { from: options.from ?? defaults.from, to: options.to ?? defaults.to };
  if (range.from > range.to) {
    throw new WorkspaceError(
      `--from ${range.from} is after --to ${range.to}`,
      2,
      'Pass a range whose first month is not after its last month.',
    );
  }
  if (!options.target) {
    throw new WorkspaceError(
      'usage: node calc-monthly-icods.js -t <workspace> [--from YYYY-MM] [--to YYYY-MM]',
      2,
      'Pass an existing workspace directory with -t.',
    );
  }
  return { target: options.target, range, help: false };
}

/** The same cache path a normal draw-progress-gif run reads and writes. */
export function resolveUsageCachePath(target) {
  return path.join(target, CACHE_DIRECTORY, CACHE_FILE_NAME);
}

/**
 * Aggregate the workspace logs with the GIF date key, then price them with the
 * GIF defaults. `configDir` stays implicit so CLAUDE_CONFIG_DIR keeps working.
 */
// [::TICKET::] PX-495 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-495 --for-spec --no-implementation-order`.
export async function loadUsageSeries(target, cachePath) {
  const aggregation = await aggregateUsage({
    directory: target,
    cachePath,
    dateKey: (ms) => displayDateKey(ms, 'ms'),
  });
  return { aggregation, series: dailySeries(aggregation.groups) };
}

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
function assertWorkspaceDirectory(target) {
  let stat;
  try {
    stat = fs.statSync(target);
  } catch {
    throw new WorkspaceError(`target is not a directory: ${target}`, EXIT_INVALID_INPUT, 'Pass an existing workspace directory with -t.');
  }
  if (!stat.isDirectory()) {
    throw new WorkspaceError(`target is not a directory: ${target}`, EXIT_INVALID_INPUT, 'Pass an existing workspace directory with -t.');
  }
}

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
function writeAggregationWarnings(aggregation, stderr) {
  if (aggregation.invalidJson > 0) {
    stderr.write(`[WARN] skipped invalid JSON lines: ${aggregation.invalidJson}\n`);
  }
  if (aggregation.invalidTimestamp > 0) {
    stderr.write(`[WARN] skipped invalid timestamps: ${aggregation.invalidTimestamp}\n`);
  }
}

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
function rangeHasRecords(series, range) {
  return (series || []).some((entry) => {
    const month = entry.date.slice(0, MONTH_KEY_LENGTH);
    return month >= range.from && month <= range.to;
  });
}

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
/** Render the first-line warning; color is opt-in so piped output stays plain. */
export function formatWarningLine(message, useColor = false) {
  const line = `[WARN] ${message}`;
  return useColor ? `${WARNING_COLOR}${line}${RESET_COLOR}` : line;
}

// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
function supportsColor(stdout) {
  return Boolean(stdout && stdout.isTTY) && process.env.NO_COLOR === undefined;
}

/**
 * Unique model names in the aggregation, in code-unit order.
 *
 * The aggregation keeps one group per date and model, so the model dimension is
 * already present before the daily merge. Sorting with the default comparator
 * keeps the section order locale-independent and therefore byte-stable.
 *
 * @param {Array<{ model?: string }>} groups
 * @returns {string[]}
 */
// [::TICKET::] PX-513 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-513 --for-spec --no-implementation-order`.
export function collectModelNames(groups = []) {
  const names = new Set();
  for (const group of groups) {
    const model = group?.model ?? UNKNOWN_MODEL_LABEL;
    if (model === SYNTHETIC_MODEL_NAME) continue;
    names.add(model);
  }
  return [...names].sort();
}

/**
 * Monthly rows for one model.
 *
 * dailySeries prices each group with its own model's table when no explicit
 * prices are passed, so filtering before the merge preserves per-model rates.
 *
 * @param {Array<object>} groups
 * @param {string} model
 * @param {{ from: string, to: string }} range
 * @returns {Array<object>}
 */
// [::TICKET::] PX-513 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-513 --for-spec --no-implementation-order`.
export function buildMonthlyRowsForModel(groups = [], model, range = {}) {
  const modelGroups = groups.filter((group) => (group?.model ?? UNKNOWN_MODEL_LABEL) === model);
  return buildMonthlyUsageRows(dailySeries(modelGroups), range);
}

// [::TICKET::] PX-513, PX-514 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-513|PX-514)' --for-spec --no-implementation-order`.
function splitMonthlyTable(table) {
  const lines = String(table).split('\n');
  return {
    header: lines.slice(0, TABLE_HEADER_LINE_COUNT),
    body: lines.slice(TABLE_HEADER_LINE_COUNT),
  };
}

/**
 * Render the report: one shared header, one table per model, then a TOTAL table.
 *
 * The TOTAL body is the merged-series table body. Displayed per-model values
 * are each rounded up independently, so their sum can exceed the displayed
 * TOTAL; the raw monthly rows still partition exactly.
 *
 * @param {{ groups?: Array<object>, combinedRows?: Array<object>, context?: object }} input
 * @returns {string}
 */
// [::TICKET::] PX-513 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-513 --for-spec --no-implementation-order`.
export function renderMonthlyReport({ groups = [], combinedRows = [], context = {} } = {}) {
  const modelNames = collectModelNames(groups);
  const combinedTable = formatMonthlyIcodTable(combinedRows, context);
  if (modelNames.length === 0) {
    // No model is known when the workspace has no records; keep the legacy
    // single zero table instead of inventing a model label.
    return combinedTable;
  }
  const combined = splitMonthlyTable(combinedTable);
  const lines = [...combined.header];
  // The table header owns one trailing blank line; dropping it here lets every
  // section add exactly one separator blank line instead of two before the first.
  while (lines.at(-1) === '') lines.pop();
  for (const model of modelNames) {
    const modelRows = buildMonthlyRowsForModel(groups, model, context.range);
    const modelTable = splitMonthlyTable(formatMonthlyIcodTable(modelRows, context));
    lines.push('', `${MODEL_SECTION_PREFIX}${model}`, ...modelTable.body);
  }
  lines.push('', `${MODEL_SECTION_PREFIX}${TOTAL_SECTION_LABEL}`, ...combined.body);
  return lines.join('\n');
}

/** Run the report and write the table to stdout. */
// [::TICKET::] PX-453 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-453 --for-spec --no-implementation-order`.
export async function run(options, io = {}) {
  const stdout = io.stdout || process.stdout;
  const stderr = io.stderr || process.stderr;
  const now = io.now || new Date();
  const target = path.resolve(expandHome(options.target));
  assertWorkspaceDirectory(target);
  const cachePath = resolveUsageCachePath(target);
  const { aggregation, series } = await loadUsageSeries(target, cachePath);
  // The cache can still hold records when this machine has no local logs for
  // the workspace; draw-progress-gif renders those cached records, so this
  // report must not reject the same workspace. With neither source, render a
  // zero table and put the reason on the first stdout line.
  const hasSeries = series.length > 0;
  const noLocalLogs = aggregation.projects.length === 0;
  if (!hasSeries) {
    stdout.write(`${formatWarningLine(`no Claude Code usage records found for ${target}; rendering zero totals`, supportsColor(stdout))}\n`);
  } else if (noLocalLogs) {
    stdout.write(`${formatWarningLine(`no local Claude Code usage logs found for ${target}; using cached usage records`, supportsColor(stdout))}\n`);
  }
  writeAggregationWarnings(aggregation, stderr);
  if (hasSeries && !rangeHasRecords(series, options.range)) {
    stderr.write(`[WARN] no usage records in ${options.range.from}..${options.range.to}; all months are zero\n`);
  }
  const rows = buildMonthlyUsageRows(series, options.range);
  const currentMonth = resolveDefaultMonthRange(now).to;
  const report = renderMonthlyReport({
    groups: aggregation.groups,
    combinedRows: rows,
    context: { target, range: options.range, currentMonth },
  });
  // Keep one blank line between the report and the next shell prompt.
  stdout.write(`${report}\n\n`);
  return { rows, aggregation };
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const options = parseArgs(argv);
    if (options.help) {
      process.stdout.write(HELP_TEXT);
      return;
    }
    await run(options);
  } catch (error) {
    if (error instanceof WorkspaceError) {
      process.stderr.write(`[ERROR] ${error.message}\nCause: ${error.message}\nAction: ${error.action || 'Fix the input and re-run.'}\n`);
      process.exit(error.exitCode || EXIT_INVALID_INPUT);
    }
    process.stderr.write(`[ERROR] ${error.message}\nCause: unexpected failure\nAction: Inspect the error and re-run.\n`);
    process.exit(EXIT_UNEXPECTED_FAILURE);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
