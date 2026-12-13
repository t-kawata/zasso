#!/usr/bin/env node
/**
 * verify-command-prose.mjs — read-only command-prose verifier.
 *
 * It compares every command and CLAUDE.md with a baseline, checks that every script
 * reference and flag resolves, and names every removed normative line that no GATE,
 * STOP, or test line replaces. It never writes a file.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export const NORMATIVE_MARKERS = Object.freeze([
  'MUST', 'MUST NOT', 'GATE', 'STOP', 'OUT', 'CMD',
  'prohibition', 'invariant', 'contract',
]);
export const COMMON_FLAGS = Object.freeze([
  '--help', '--json', '--workspace', '--ticket', '--full', '--write', '--target',
  '--apply', '--dry-run', '--record', '--verbose', '--check', '--mode', '--stage',
  '--package', '--cut-index', '--chosen-by',
]);
const NORMATIVE_PATTERN = new RegExp(`\\b(${NORMATIVE_MARKERS.join('|').replace('MUST NOT', 'MUST(?:\\s+NOT)?')})\\b|prohibition|invariant|contract`, 'i');
const SCRIPT_PATTERN = /(?:^|\s)node\s+("[^"]+"|'[^']+'|[^\s`"']+\.(?:js|mjs|cjs))/g;
const FLAG_PATTERN = /--[a-z0-9-]+/g;
const TOKEN_BYTES = 4;
// A gate pointer is an enforcer when it names at least a quarter of the removed
// line's content words. The exact wording may change; the subject must not.
const ENFORCER_TERM_RATIO = 0.25;

/** Normalize a script path written inside a command prompt. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function normalizeScriptPath(script) {
  return script
    .replaceAll('"', '')
    .replaceAll("'", '')
    .replaceAll('$(git rev-parse --show-toplevel)/.claude', '.claude')
    .replaceAll('$CLAUDE_DIR', '.claude');
}

/** Every script invocation with the flags on its line. */
export function extractScriptReferences(text) {
  const references = [];
  const seen = new Set();
  for (const line of String(text).split('\n')) {
    SCRIPT_PATTERN.lastIndex = 0;
    let match;
    while ((match = SCRIPT_PATTERN.exec(line)) !== null) {
      const script = normalizeScriptPath(match[1]);
      if (script.includes('$') || script.includes('<')) continue;
      const flags = [...new Set(line.match(FLAG_PATTERN) ?? [])];
      const identity = `${script}|${flags.join(',')}`;
      if (seen.has(identity)) continue;
      seen.add(identity);
      references.push({ script, flags });
    }
  }
  return references;
}

/** Every line carrying a normative marker. */
export function extractNormativeLines(text) {
  return String(text)
    .split('\n')
    .map((line, index) => ({ line: index + 1, text: line.trim() }))
    .filter((entry) => entry.text.length > 0 && NORMATIVE_PATTERN.test(entry.text));
}

/** Baseline lines absent from the current text, and current additions. */
export function diffNormative(before, current) {
  const beforeText = new Set(before);
  const currentText = new Set(current);
  return {
    removed: before.filter((line) => !currentText.has(line)),
    added: current.filter((line) => !beforeText.has(line)),
  };
}

/** Significant words of a line, used to match a removed line to its enforcer. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function significantTerms(text) {
  return [...new Set(String(text).toLowerCase().split(/[^a-z0-9_]+/).filter((word) => word.length > 3))];
}

/** Whether a current GATE/STOP/test line covers the removed normative line. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function isEnforced(removedText, currentText) {
  const terms = significantTerms(removedText);
  if (terms.length === 0) return true;
  const current = String(currentText);
  const hasEnforcer = current
    .split('\n')
    .some((line) => /\bGATE\b|\bSTOP\b|\.test\./.test(line));
  if (!hasEnforcer) return false;
  const required = Math.max(1, Math.ceil(terms.length * ENFORCER_TERM_RATIO));
  const lower = current.toLowerCase();
  return terms.filter((term) => lower.includes(term)).length >= required;
}

/** Flags a script source accepts, from its literal `--flag` occurrences. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function flagsOfScript(scriptPath) {
  try {
    const source = readFileSync(scriptPath, 'utf8');
    const flags = new Set(source.match(FLAG_PATTERN) ?? []);
    // Most harness scripts parse `argumentFor(args, 'name')` rather than a literal.
    for (const match of source.matchAll(/argument(?:For|Value)\([^,]+,\s*['"]([a-z0-9-]+)['"]\)/g)) {
      flags.add(`--${match[1]}`);
    }
    for (const match of source.matchAll(/startsWith\(['"]--([a-z0-9-]+)=?['"]\)/g)) {
      flags.add(`--${match[1]}`);
    }
    for (const match of source.matchAll(/--([a-z0-9-]+)=/g)) {
      flags.add(`--${match[1]}`);
    }
    return flags;
  } catch {
    return new Set();
  }
}

/** The baseline text, from a directory or git HEAD. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function baselineText(workspaceRoot, file, baseline) {
  if (typeof baseline === 'string' && baseline.length > 0) {
    const path = join(baseline, file);
    return existsSync(path) ? readFileSync(path, 'utf8') : null;
  }
  try {
    return execFileSync('git', ['show', `HEAD:${file}`], {
      cwd: workspaceRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

/** Metrics for one text. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function metricsOf(text) {
  const characters = text.length;
  return {
    lines: text.split('\n').length,
    chars: characters,
    tokens: Math.ceil(characters / TOKEN_BYTES),
    normativeCount: extractNormativeLines(text).length,
  };
}

/** The files this verifier owns, relative to the workspace root. */
// [::TICKET::] PX-507 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key='(PX-507)' --for-spec --no-implementation-order`.
function collectFiles(workspaceRoot) {
  const files = [];
  const commandsDir = join(workspaceRoot, '.claude', 'commands');
  if (existsSync(commandsDir)) {
    for (const name of readdirSync(commandsDir).filter((entry) => entry.endsWith('.md')).sort()) {
      files.push(relative(workspaceRoot, join(commandsDir, name)));
    }
  }
  if (existsSync(join(workspaceRoot, 'CLAUDE.md'))) files.push('CLAUDE.md');
  return files;
}

/**
 * Verify commands and CLAUDE.md against a baseline.
 *
 * @param {{ workspaceRoot: string, baseline?: string | null }} input
 * @returns {{ files: object[], findings: object[], metrics: object, summary: object }}
 */
export function verifyCommandProse({ workspaceRoot, baseline = null } = {}) {
  const files = [];
  const findings = [];
  const beforeTotals = { lines: 0, chars: 0, tokens: 0, normativeCount: 0 };
  const afterTotals = { lines: 0, chars: 0, tokens: 0, normativeCount: 0 };

  for (const file of collectFiles(workspaceRoot)) {
    const current = readFileSync(join(workspaceRoot, file), 'utf8');
    const before = baselineText(workspaceRoot, file, baseline) ?? current;
    const scriptRefs = extractScriptReferences(current).map((reference) => {
      const scriptPath = join(workspaceRoot, reference.script);
      const exists = existsSync(scriptPath);
      const allowed = new Set([...COMMON_FLAGS, ...flagsOfScript(scriptPath)]);
      const unsupported = reference.flags.filter((flag) => !allowed.has(flag));
      return { ...reference, exists, unsupported };
    });

    for (const reference of scriptRefs) {
      if (!reference.exists) {
        findings.push({
          code: 'DANGLING_SCRIPT',
          file,
          line: null,
          why: `the referenced script ${reference.script} does not exist`,
          fix: 'correct the path or add the script',
        });
      }
      for (const flag of reference.unsupported) {
        findings.push({
          code: 'UNSUPPORTED_FLAG',
          file,
          line: null,
          why: `the script ${reference.script} does not declare ${flag}`,
          fix: 'use a declared flag or add the flag to the script',
        });
      }
    }

    const beforeNormative = extractNormativeLines(before).map((entry) => entry.text);
    const currentNormative = extractNormativeLines(current).map((entry) => entry.text);
    const diff = diffNormative(beforeNormative, currentNormative);
    for (const removed of diff.removed) {
      if (isEnforced(removed, current)) continue;
      findings.push({
        code: 'NORMATIVE_LINE_UNENFORCED',
        file,
        line: null,
        why: `the baseline normative line is gone and no GATE/STOP/test line names it: ${removed}`,
        fix: 'restore the line or add a GATE/STOP pointer that names its enforcer',
      });
    }

    const beforeMetrics = metricsOf(before);
    const afterMetrics = metricsOf(current);
    for (const key of Object.keys(beforeTotals)) {
      beforeTotals[key] += beforeMetrics[key];
      afterTotals[key] += afterMetrics[key];
    }
    files.push({
      file,
      before,
      current,
      scriptRefs,
      normative: { before: beforeNormative, current: currentNormative, ...diff },
      metrics: { before: beforeMetrics, after: afterMetrics },
    });
  }

  return {
    files,
    findings,
    metrics: { before: beforeTotals, after: afterTotals },
    summary: {
      files: files.length,
      findings: findings.length,
      reducedLines: beforeTotals.lines - afterTotals.lines,
      reducedTokens: beforeTotals.tokens - afterTotals.tokens,
    },
  };
}

/** Concise Markdown report. */
export function renderProseReport(model) {
  const lines = ['# Prose check', '| File | Lines | Tokens | Normative | Findings |', '|---|---|---|---|---|'];
  for (const file of model.files) {
    const count = model.findings.filter((finding) => finding.file === file.file).length;
    lines.push(`| ${file.file} | ${file.metrics.before.lines}→${file.metrics.after.lines} | ${file.metrics.before.tokens}→${file.metrics.after.tokens} | ${file.metrics.before.normativeCount}→${file.metrics.after.normativeCount} | ${count} |`);
  }
  lines.push(`Totals: ${model.metrics.before.lines}→${model.metrics.after.lines} lines · ${model.metrics.before.tokens}→${model.metrics.after.tokens} tokens · ${model.findings.length} finding(s)`);
  for (const finding of model.findings) {
    lines.push(`- ${finding.code} ${finding.file}: ${finding.why} → ${finding.fix}`);
  }
  return lines.join('\n');
}

/** CLI entry point. */
export function main(argv = process.argv.slice(2)) {
  let workspaceRoot = process.cwd();
  let baseline = null;
  let check = false;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--check') check = true;
    else if (token === '--json') json = true;
    else if (token.startsWith('--workspace=')) workspaceRoot = token.slice('--workspace='.length);
    else if (token === '--workspace') workspaceRoot = argv[++index];
    else if (token.startsWith('--baseline=')) baseline = token.slice('--baseline='.length);
    else if (token === '--baseline') baseline = argv[++index];
  }
  const model = verifyCommandProse({ workspaceRoot, baseline });
  process.stdout.write(`${json ? JSON.stringify(model, null, 2) : renderProseReport(model)}\n`);
  if (check && model.findings.length > 0) return 1;
  return 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exit(main());
}
