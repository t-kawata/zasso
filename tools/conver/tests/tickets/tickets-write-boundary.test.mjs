// @verifies C001 — atomic ticket write integrity
// @verifies C002 — single writer coverage
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

const { condenseAfterWrite } = require('../../.claude/scripts/tickets/lib/condense-after-write.js');

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function listScriptFiles(directory) {
  const files = [];
  const walk = (current) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'tests' || entry.name === 'node_modules' || entry.name === 'fixtures') continue;
        walk(full);
      } else if (entry.isFile() && /\.(?:cjs|mjs|js)$/.test(entry.name) && !/\.test\./.test(entry.name)) {
        files.push(full);
      }
    }
  };
  walk(directory);
  return files.sort();
}

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function callArguments(line, api) {
  const marker = `fs.${api}(`;
  const start = line.indexOf(marker);
  if (start < 0) return [];
  const args = [];
  let current = '';
  let depth = 1;
  let quote = null;
  for (let index = start + marker.length; index < line.length && depth > 0; index += 1) {
    const character = line[index];
    if (quote !== null) {
      current += character;
      if (character === quote && line[index - 1] !== '\\') quote = null;
      continue;
    }
    if (character === '"' || character === "'") {
      quote = character;
      current += character;
      continue;
    }
    if (character === '(') {
      depth += 1;
      current += character;
      continue;
    }
    if (character === ')') {
      depth -= 1;
      if (depth === 0) {
        args.push(current.trim());
        break;
      }
      current += character;
      continue;
    }
    if (character === ',' && depth === 1) {
      args.push(current.trim());
      current = '';
      continue;
    }
    current += character;
  }
  return args;
}

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function destinationOfCall(line, api) {
  const args = callArguments(line, api);
  return api === 'writeFileSync' || api === 'writeFile' ? (args[0] ?? '') : (args[1] ?? '');
}

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function isTicketsTargetExpression(expression) {
  const text = expression.trim();
  return /Tickets\.json/.test(text)
    || /^(?:[A-Za-z_$][\w$]*\.)?(?:ticketsPath|ticketPath|ticketsFile|resolvedTicketsPath)$/.test(text)
    || /^rp$/.test(text);
}

// [::TICKET::] PX-521 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-521 --for-spec --no-implementation-order`.
function scanDirectTicketsWriters(root) {
  const findings = [];
  const scriptsRoot = path.join(root, '.claude', 'scripts');
  for (const file of listScriptFiles(scriptsRoot)) {
    if (path.basename(file) === 'atomic-write.js' && file.includes(`${path.sep}lib${path.sep}`)) continue;
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index];
      for (const api of ['writeFileSync', 'writeFile', 'copyFileSync', 'renameSync']) {
        if (!line.includes(`fs.${api}(`)) continue;
        const destination = destinationOfCall(line, api);
        if (destination !== '' && isTicketsTargetExpression(destination)) {
          findings.push({ file: path.relative(root, file), line: index + 1, text: line.trim() });
        }
      }
    }
  }
  return findings;
}

test('PX-521 C002: no harness script writes or copies Tickets.json outside the shared atomic writer', () => {
  const findings = scanDirectTicketsWriters(REPO_ROOT);
  assert.deepEqual(findings, []);

  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), 'tickets-scan-'));
  try {
    const scripts = path.join(fixture, '.claude', 'scripts');
    fs.mkdirSync(scripts, { recursive: true });
    fs.writeFileSync(path.join(scripts, 'bad.js'), "fs.writeFileSync(ticketsPath, '{}');\n", 'utf8');
    const fixtureFindings = scanDirectTicketsWriters(fixture);
    assert.equal(fixtureFindings.length, 1);
    assert.match(fixtureFindings[0].file, /bad\.js$/);
  } finally {
    fs.rmSync(fixture, { recursive: true, force: true });
  }
});

test('PX-521 C001: condense-after-write refuses an invalid backup without truncating Tickets.json', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'condense-invalid-backup-'));
  const ticketsPath = path.join(directory, 'Tickets.json');
  const backupPath = path.join(directory, 'Tickets.pre-approve.json');
  try {
    fs.writeFileSync(ticketsPath, '{"phases":[]}\n', 'utf8');
    fs.writeFileSync(backupPath, '', 'utf8');
    const before = fs.readFileSync(ticketsPath, 'utf8');
    assert.throws(
      () => condenseAfterWrite({
        ticketsPath,
        backupPath,
        run: () => ({ status: 1, stderr: 'condense refused' }),
      }),
      /JSON|empty/i,
    );
    assert.equal(fs.readFileSync(ticketsPath, 'utf8'), before);
    assert.equal(fs.readdirSync(directory).some((name) => name.includes('.tmp-')), false);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test('PX-521 C001: split-step staging promotion validates JSON and keeps the real Tickets.json intact', async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'split-step-promote-'));
  const ticketsPath = path.join(directory, 'Tickets.json');
  try {
    fs.writeFileSync(ticketsPath, '{"phases":[]}\n', 'utf8');
    const before = fs.readFileSync(ticketsPath, 'utf8');
    const module = await import('../../.claude/scripts/drill-rfc-down/split-step.js');
    assert.equal(typeof module.promoteStagingToReal, 'function');
    fs.writeFileSync(module.stagingPathOf(ticketsPath), '', 'utf8');
    assert.throws(() => module.promoteStagingToReal(ticketsPath), /JSON|empty/i);
    assert.equal(fs.readFileSync(ticketsPath, 'utf8'), before);
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
