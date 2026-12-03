#!/usr/bin/env node
/**
 * repair-history.js — reconstruct missing completion evidence from workspace records.
 *
 * Usage:
 *   node repair-history.js --root=<workspace> [--stage=grill] [--dry-run|--apply]
 *                          [--tolerance-ms=60000] [--quiet]
 *
 * The command writes only <package>/.conver-history.backfill.jsonl. It never edits
 * Status.json, RFC.md, DesignTree.json or the live history.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { discoverPackages, readManifests } from './progress-gif/parse.js';
import { readHistoryFile } from './progress-gif/history.js';
import { applyRepairRecords, collectRepairEvidence, REPAIR_TOLERANCE_MS } from './progress-gif/repair.js';

const DEFAULT_STAGE = 'grill';
const REPORT_ROW_LIMIT = 40;

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function parsePositiveNumber(rawValue, fallback) {
  const parsed = Number(rawValue);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

export function parseArgs(argv = process.argv.slice(2)) {
  const options = {
    root: process.cwd(),
    stages: [],
    apply: false,
    toleranceMs: REPAIR_TOLERANCE_MS,
    quiet: false,
  };
  for (const argument of argv) {
    if (argument.startsWith('--root=')) options.root = argument.slice('--root='.length);
    else if (argument.startsWith('--stage=')) {
      options.stages.push(...argument.slice('--stage='.length)
        .split(',')
        .map((stage) => stage.trim())
        .filter(Boolean));
    } else if (argument === '--apply') options.apply = true;
    else if (argument === '--dry-run') options.apply = false;
    else if (argument.startsWith('--tolerance-ms=')) {
      options.toleranceMs = parsePositiveNumber(argument.slice('--tolerance-ms='.length), REPAIR_TOLERANCE_MS);
    } else if (argument === '--quiet') options.quiet = true;
  }
  if (options.stages.length === 0) options.stages = [DEFAULT_STAGE];
  return options;
}

// [::TICKET::] PX-481 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-481 --for-spec --no-implementation-order`.
function renderMarkdownRow(record) {
  return `| ${record.packageId} | ${record.at} | ${record.source} | ${record.confidence} | ${record.derivedFrom} |`;
}

/**
 * Render the human report. JSON is the caller's wire format elsewhere; this
 * report is read by a person, so the counts and the provenance stay prose.
 */
export function renderReport({ packages, stage, evidence, applied }) {
  const alreadyComplete = evidence.skipped.filter((entry) => entry.reason === 'already-complete').length;
  const inProgress = evidence.skipped.filter((entry) => entry.state === 'GRILLING' || entry.state === 'REVIEWING');
  const exact = evidence.records.filter((record) => record.confidence === 'exact').length;
  const approximate = evidence.records.filter((record) => record.confidence === 'approx').length;
  const lines = [
    '# repair-history',
    '',
    `- stage: ${stage}`,
    `- packages scanned: ${packages.length}`,
    `- already complete: ${alreadyComplete}`,
    `- repaired exact: ${exact}`,
    `- repaired approximate: ${approximate}`,
    `- skipped in progress: ${inProgress.length}`,
    ...inProgress.map((entry) => `  - ${entry.packageId} (${entry.state})`),
    `- wrote: ${applied.written}`,
  ];
  if (evidence.records.length > 0) {
    lines.push('', '| package | at | source | confidence | derivedFrom |', '|---|---|---|---|---|');
    lines.push(...evidence.records.slice(0, REPORT_ROW_LIMIT).map(renderMarkdownRow));
    if (evidence.records.length > REPORT_ROW_LIMIT) {
      lines.push(`| … and ${evidence.records.length - REPORT_ROW_LIMIT} more | | | | |`);
    }
  }
  return `${lines.join('\n')}\n`;
}

export function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  const root = path.resolve(options.root);
  const { tree, alloc } = readManifests(root);
  const packages = discoverPackages(root, tree, alloc);
  const rootHistory = readHistoryFile(path.join(root, '.conver-history.jsonl')).records;

  for (const stage of options.stages) {
    const evidence = collectRepairEvidence({
      root,
      packages,
      stage,
      toleranceMs: options.toleranceMs,
      rootHistory,
    });
    const applied = options.apply
      ? applyRepairRecords({ root, packages, records: evidence.records })
      : { written: 0, skipped: [], warnings: [] };
    if (!options.quiet) {
      process.stdout.write(renderReport({ packages, stage, evidence, applied }));
    }
    for (const warning of [...evidence.warnings, ...applied.warnings]) {
      process.stderr.write(`${warning}\n`);
    }
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
