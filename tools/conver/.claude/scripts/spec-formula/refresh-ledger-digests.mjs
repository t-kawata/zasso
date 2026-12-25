/**
 * refresh-ledger-digests — refresh only the specification and RFC digests of a
 * validated formula ledger and sidecar.
 *
 * Rows, bodies, theories, locations and tests must already match the current
 * specification, the RFC ledger and each other. Any mismatch refuses with
 * JUDGMENT_REQUIRED and writes nothing.
 */

import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

import { extractFormulas, uniqueFormulas } from './extract.mjs';
import { parseSeedIdentity, resolveWorkspaceRoot } from './identity.mjs';
import { computeRfcDigest, readFormulaLedger, validateFormulaLedger, validateFormulaSidecar } from './ledger.mjs';
import { sha256Hex } from '../workspacify-tree/lib/hash.mjs';

const JUDGMENT_CODE = 'JUDGMENT_REQUIRED';

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function finding(code, message, extra = {}) {
  return { code, message, ...extra };
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function judgment(detail, extra = {}) {
  return finding(JUDGMENT_CODE, detail, extra);
}

/** Resolve the five files the refresh reads. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function resolveInputs(options) {
  const { packageDir, rfcDir, rfcPath, sidecarPath, specPath, workspaceRoot } = options;
  const base = resolve(packageDir ?? rfcDir ?? process.cwd());
  const resolvedRfcDir = resolve(rfcDir ?? base);
  const resolvedRfcPath = resolve(rfcPath ?? join(resolvedRfcDir, 'RFC.md'));
  const resolvedSidecarPath = resolve(sidecarPath ?? join(resolvedRfcDir, 'RFC-FORMULAS.json'));
  const resolvedWorkspace = resolve(workspaceRoot ?? resolveWorkspaceRoot(resolvedRfcDir) ?? resolvedRfcDir);

  let sidecar = null;
  if (existsSync(resolvedSidecarPath)) {
    try {
      sidecar = JSON.parse(readFileSync(resolvedSidecarPath, 'utf8'));
    } catch {
      sidecar = null;
    }
  }
  let specRel = typeof sidecar?.specPath === 'string' && sidecar.specPath.length > 0 ? sidecar.specPath : null;
  const seedPath = join(resolvedRfcDir, 'RFC-SEED.md');
  if (existsSync(seedPath)) {
    try {
      const seedSpec = parseSeedIdentity(readFileSync(seedPath, 'utf8')).sourceSpec?.path;
      if (typeof seedSpec === 'string' && seedSpec.length > 2) specRel = seedSpec;
    } catch {
      // A malformed seed is reported by the spec read below.
    }
  }
  let resolvedSpecPath = null;
  if (typeof specPath === 'string' && specPath.length > 0) {
    resolvedSpecPath = resolve(specPath);
  } else if (specRel !== null) {
    const candidates = [
      resolve(resolvedWorkspace, specRel),
      resolve(resolvedRfcDir, specRel),
      resolve(dirname(resolvedRfcDir), specRel),
    ];
    resolvedSpecPath = candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
  } else {
    resolvedSpecPath = join(resolvedRfcDir, 'spec.md');
  }
  return {
    rfcPath: resolvedRfcPath,
    sidecarPath: resolvedSidecarPath,
    specPath: resolvedSpecPath,
    specRel,
    workspaceRoot: resolvedWorkspace,
    sidecar,
  };
}

/** Normalize one heading or section label for a loose presence check. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function normalizeLabel(value) {
  return String(value ?? '').replace(/^[\s\d.§]+/, '').replace(/\s+/g, ' ').trim().toLowerCase();
}

/** Check that the RFC contains the heading a ledger row names. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function rfcLocationMatches(rfcText, location) {
  if (location === null || location === undefined) return false;
  const lines = rfcText.split('\n');
  if (!Number.isInteger(location.lineStart) || location.lineStart < 1 || location.lineStart > lines.length) return false;
  if (!Number.isInteger(location.lineEnd) || location.lineEnd < location.lineStart || location.lineEnd > lines.length) return false;
  const section = String(location.section ?? location.path ?? '').trim();
  if (section.length === 0) return false;
  const headings = lines
    .map((line) => /^#{1,6}\s+(.+)$/.exec(line))
    .filter((heading) => heading !== null)
    .map((heading) => ({ raw: heading[1].trim(), normalized: normalizeLabel(heading[1]) }));
  if (/^\d+(?:\.\d+)*$/.test(section)) {
    return headings.some((heading) => {
      const number = /^(\d+(?:\.\d+)*)(?:\b|[.):])/.exec(heading.raw);
      return number !== null && number[1] === section;
    });
  }
  const leaf = normalizeLabel(section.split('>').at(-1));
  if (leaf.length === 0) return false;
  return headings.some((heading) => heading.normalized === leaf
    || heading.normalized.startsWith(`${leaf} `)
    || heading.normalized.includes(leaf));
}

/** Verify sidecar rows against current extraction and ledger rows. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function validateRows(options) {
  const { sidecar, ledger, specText, rfcText, specPath, specRel } = options;
  const findings = [];
  if (!Array.isArray(sidecar.formulas)) {
    findings.push(judgment('sidecar formulas must be an array'));
    return findings;
  }
  const parity = validateFormulaSidecar(sidecar, {
    ...ledger,
    specDigest: typeof sidecar.specDigest === 'string' ? sidecar.specDigest : ledger.specDigest,
    rfcDigest: typeof sidecar.rfcDigest === 'string' ? sidecar.rfcDigest : ledger.rfcDigest,
  });
  for (const entry of parity) findings.push(judgment(entry.message, { detail: entry }));

  const extracted = new Map(uniqueFormulas(extractFormulas(specText)).map((formula) => [formula.id, formula]));
  const specBase = basename(specPath);
  for (const formula of sidecar.formulas) {
    if (formula === null || typeof formula !== 'object') {
      findings.push(judgment('sidecar carries a non-object formula row'));
      continue;
    }
    const current = extracted.get(formula.id);
    if (current === undefined) {
      findings.push(judgment(`formula ${formula.id} is absent from the current specification`, { formulaId: formula.id }));
      continue;
    }
    const mismatched = [];
    if (formula.digest !== current.digest) mismatched.push('digest');
    if (formula.body !== current.body) mismatched.push('body');
    if (formula.normalized !== current.normalized) mismatched.push('normalized');
    if (formula.display !== current.display) mismatched.push('display');
    const location = formula.specLocation ?? {};
    if (location.lineStart !== current.lineStart || location.lineEnd !== current.lineEnd) mismatched.push('location');
    if (typeof location.path === 'string' && location.path.length > 0
        && basename(location.path) !== specBase && specRel !== null && location.path !== specRel) {
      mismatched.push('location-path');
    }
    if (mismatched.length > 0) {
      findings.push(judgment(`formula ${formula.id} differs from the current specification: ${mismatched.join(', ')}`, {
        formulaId: formula.id,
        fields: mismatched,
      }));
      continue;
    }
    const ledgerRow = ledger.rows.find((row) => row.id === formula.id);
    if (ledgerRow === undefined || !rfcLocationMatches(rfcText, ledgerRow.rfcLocation)) {
      findings.push(judgment(`formula ${formula.id} does not resolve to a current RFC location`, { formulaId: formula.id }));
    }
  }
  return findings;
}

/** Replace only the two digest metadata lines inside the RFC ledger appendix. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function updateLedgerText(rfcText, specDigest, rfcDigest) {
  const lines = rfcText.split('\n');
  let inLedger = false;
  let replacedSpec = false;
  let replacedRfc = false;
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (/^#{1,6}\s+Formula ledger\s*$/.test(line)) {
      inLedger = true;
      continue;
    }
    if (inLedger && /^#{1,6}\s+/.test(line)) inLedger = false;
    if (!inLedger) continue;
    if (/^-\s+specDigest:\s*`[0-9a-f]{64}`\s*$/.test(line)) {
      lines[index] = `- specDigest: \`${specDigest}\``;
      replacedSpec = true;
    } else if (/^-\s+rfcDigest:\s*`[0-9a-f]{64}`\s*$/.test(line)) {
      lines[index] = `- rfcDigest: \`${rfcDigest}\``;
      replacedRfc = true;
    }
  }
  return replacedSpec && replacedRfc ? lines.join('\n') : null;
}

/** Replace only the top-level digest values while preserving sidecar bytes. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function updateSidecarText(sidecarText, specDigest, rfcDigest) {
  let updated = sidecarText.replace(/("specDigest"\s*:\s*")[0-9a-f]{64}(")/, `$1${specDigest}$2`);
  updated = updated.replace(/("rfcDigest"\s*:\s*")[0-9a-f]{64}(")/, `$1${rfcDigest}$2`);
  try {
    const parsed = JSON.parse(updated);
    if (parsed.specDigest !== specDigest || parsed.rfcDigest !== rfcDigest) return null;
  } catch {
    return null;
  }
  return updated;
}

// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
function writeAtomic(filePath, text) {
  const staged = `${filePath}.refresh-${process.pid}.tmp`;
  writeFileSync(staged, text, 'utf8');
  renameSync(staged, filePath);
}

/**
 * Refresh the metadata digests of one package's formula ledger and sidecar.
 *
 * @param {{ packageDir?: string, rfcDir?: string, rfcPath?: string, sidecarPath?: string,
 *   specPath?: string, workspaceRoot?: string, write?: boolean }} input
 * @returns {{ ok: boolean, changed: boolean, written: boolean, specDigest?: string,
 *   rfcDigest?: string, findings: Array<object> }}
 */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
export function refreshLedgerDigests(input = {}) {
  const write = input.write === true;
  const inputs = resolveInputs(input);
  const { rfcPath, sidecarPath, specPath, specRel, sidecar } = inputs;
  if (sidecar === null) {
    return { ok: false, changed: false, written: false, findings: [judgment(`sidecar is missing or unreadable: ${sidecarPath}`)] };
  }
  if (!existsSync(rfcPath)) {
    return { ok: false, changed: false, written: false, findings: [judgment(`RFC is missing: ${rfcPath}`)] };
  }
  if (!existsSync(specPath)) {
    return { ok: false, changed: false, written: false, findings: [judgment(`specification is missing: ${specPath}`)] };
  }
  const rfcText = readFileSync(rfcPath, 'utf8');
  const sidecarText = readFileSync(sidecarPath, 'utf8');
  const specBytes = readFileSync(specPath);
  const specText = specBytes.toString('utf8');
  const ledger = readFormulaLedger(rfcText);
  if (ledger === null) {
    return { ok: false, changed: false, written: false, findings: [judgment('the RFC carries no Formula ledger appendix')] };
  }
  const ledgerFindings = validateFormulaLedger(ledger);
  if (ledgerFindings.length > 0) {
    return {
      ok: false,
      changed: false,
      written: false,
      findings: ledgerFindings.map((entry) => judgment(entry.message, { detail: entry })),
    };
  }
  const rowFindings = validateRows({
    sidecar,
    ledger,
    specText,
    rfcText,
    specPath,
    specRel: specRel ?? null,
  });
  if (rowFindings.length > 0) {
    return { ok: false, changed: false, written: false, findings: rowFindings };
  }

  const specDigest = sha256Hex(specBytes);
  const rfcDigest = computeRfcDigest(rfcText);
  const nextRfcText = updateLedgerText(rfcText, specDigest, rfcDigest);
  const nextSidecarText = updateSidecarText(sidecarText, specDigest, rfcDigest);
  if (nextRfcText === null || nextSidecarText === null) {
    return {
      ok: false,
      changed: false,
      written: false,
      findings: [judgment('ledger or sidecar metadata could not be replaced byte-preservingly')],
    };
  }
  const nextLedger = readFormulaLedger(nextRfcText);
  const nextSidecar = JSON.parse(nextSidecarText);
  const nextParity = validateFormulaSidecar(nextSidecar, nextLedger);
  if (nextParity.length > 0) {
    return {
      ok: false,
      changed: false,
      written: false,
      findings: nextParity.map((entry) => judgment(entry.message, { detail: entry })),
    };
  }
  const changed = ledger.specDigest !== specDigest
    || ledger.rfcDigest !== rfcDigest
    || sidecar.specDigest !== specDigest
    || sidecar.rfcDigest !== rfcDigest;
  let written = false;
  if (write && changed) {
    writeAtomic(rfcPath, nextRfcText);
    writeAtomic(sidecarPath, nextSidecarText);
    written = true;
  }
  return { ok: true, changed, written, specDigest, rfcDigest, findings: [] };
}

/** CLI entry point used by the wrapper and tests. */
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
export function main(argv = process.argv.slice(2)) {
  const argument = (name) => {
    const prefix = `--${name}=`;
    const match = argv.find((entry) => entry.startsWith(prefix));
    return match === undefined ? null : match.slice(prefix.length);
  };
  const result = refreshLedgerDigests({
    packageDir: argument('package') ?? argument('rfc-dir') ?? process.cwd(),
    rfcDir: argument('rfc-dir'),
    rfcPath: argument('rfc'),
    sidecarPath: argument('sidecar'),
    specPath: argument('spec'),
    workspaceRoot: argument('workspace'),
    write: argv.includes('--write'),
  });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return result.ok ? 0 : 1;
}
