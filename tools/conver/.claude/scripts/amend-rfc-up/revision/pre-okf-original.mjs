/**
 * The portable pre-OKF original: a build input plus every applied revision.
 *
 * Build mode keeps the v1 contract (one source, one hash). Update mode writes a
 * v2 composite so the installed skill keeps the input it was built from and
 * every document applied on top of it. Markers carry the declared byte length,
 * so a marker-like line inside a payload is data, not a section boundary.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, isAbsolute } from 'node:path';

import { sha256Text } from './determinism.mjs';
// A stored path names no machine; expand `~` before any filesystem resolution.
import { fromHomeRelative } from '../../lib/path-utils.js';

export const PRE_OKF_V1 = 'pre-okf-original/v1';
export const PRE_OKF_V2 = 'pre-okf-original/v2';

const BASELINE_ROLE = 'baseline';
const REVISION_ROLE = 'revision';
const MARKER_LINE = /^<!-- pre-okf-(baseline|revision): (.+?) sha256=([0-9a-f]{64}) bytes=(\d+)(?: date=([^\s]+))? -->$/;
const DEFAULT_BASELINE_ALIAS = 'sources/pre-okf-original.md';
const LINE_FEED_BYTE = 0x0a;

export function normalizeOriginalText(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n');
}

/**
 * A structured failure shared by both verifiers. `finding` is the string the
 * verifier reports; `code` keeps script callers from parsing prose.
 */
// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function originalError(finding, message) {
  const [code] = finding.split(':');
  return Object.assign(new Error(message), { code, finding });
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function assertAlias(alias) {
  if (typeof alias !== 'string' || alias.length === 0 || /[\n\r]|-->/.test(alias)) {
    throw originalError('PRE_OKF_ORIGINAL_INVALID:alias', `invalid original alias: ${alias}`);
  }
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function renderMarker({ role, alias, sha256, bytes, date }) {
  assertAlias(alias);
  const datePart = date ? ` date=${date}` : '';
  return `<!-- pre-okf-${role}: ${alias} sha256=${sha256} bytes=${bytes}${datePart} -->\n`;
}

/**
 * Render the cumulative original and its ledger.
 *
 * @param {{baselineOriginal:{alias:string,text:string}, revisions:Array<{alias:string,text:string,date?:string}>}} input
 * @returns {{text:string, ledger:object}}
 */
export function renderPreOkfOriginalV2({ baselineOriginal, revisions }) {
  if (!baselineOriginal || typeof baselineOriginal.text !== 'string') {
    throw originalError('PRE_OKF_ORIGINAL_INVALID:baseline', 'baseline original is required');
  }
  if (!Array.isArray(revisions) || revisions.length === 0) {
    throw originalError('PRE_OKF_ORIGINAL_INVALID:revision', 'at least one revision is required');
  }

  const baselineText = normalizeOriginalText(baselineOriginal.text);
  const baselineRecord = sourceRecord({ role: BASELINE_ROLE, alias: baselineOriginal.alias, text: baselineText });
  const sources = [baselineRecord];
  const chunks = [renderMarker(baselineRecord), baselineText];

  for (const revision of revisions) {
    const text = normalizeOriginalText(revision.text);
    const record = sourceRecord({ role: REVISION_ROLE, alias: revision.alias, text, date: revision.date });
    sources.push(record);
    chunks.push(renderMarker(record), text);
  }

  const text = chunks.join('');
  const ledger = {
    schema: PRE_OKF_V2,
    sources,
    sha256: sha256Text(text),
    bytes: Buffer.byteLength(text, 'utf8'),
  };
  return { text, ledger };
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function sourceRecord({ role, alias, text, date }) {
  assertAlias(alias);
  const record = {
    role,
    alias,
    sha256: sha256Text(text),
    bytes: Buffer.byteLength(text, 'utf8'),
  };
  if (date) record.date = date;
  return record;
}

/**
 * Split a composite back into sections. Section boundaries come from the
 * declared byte length; the marker bytes are never searched inside a payload.
 *
 * @param {string} composite
 * @returns {{text:string, sections:Array<object>}}
 */
export function splitPreOkfOriginalV2(composite) {
  const text = normalizeOriginalText(composite);
  const bytes = Buffer.from(text, 'utf8');
  const sections = [];
  let cursor = 0;
  let baselineSeen = false;

  while (cursor < bytes.length) {
    const lineEnd = bytes.indexOf(LINE_FEED_BYTE, cursor);
    if (lineEnd === -1) {
      throw originalError('PRE_OKF_ORIGINAL_INVALID:marker', 'a marker line is unterminated');
    }
    const line = bytes.subarray(cursor, lineEnd).toString('utf8');
    const match = MARKER_LINE.exec(line);
    if (!match) {
      throw originalError('PRE_OKF_ORIGINAL_INVALID:marker', `expected a section marker at byte ${cursor}`);
    }
    const [, role, alias, sha256, byteCount, date] = match;
    if (role === BASELINE_ROLE) {
      if (baselineSeen || sections.length !== 0) {
        throw originalError('PRE_OKF_ORIGINAL_INVALID:order', 'the baseline section must come first and appear once');
      }
      baselineSeen = true;
    }
    const payloadStart = lineEnd + 1;
    const payloadEnd = payloadStart + Number(byteCount);
    if (payloadEnd > bytes.length) {
      throw originalError('PRE_OKF_ORIGINAL_INVALID:length', `section ${alias} declares more bytes than the file holds`);
    }
    const payload = bytes.subarray(payloadStart, payloadEnd).toString('utf8');
    const actualHash = sha256Text(payload);
    if (actualHash !== sha256) {
      throw originalError(`PRE_OKF_ORIGINAL_DRIFT:${role}`, `section ${alias} does not match its declared hash`);
    }
    sections.push({
      role,
      alias,
      sha256,
      bytes: Number(byteCount),
      date: date ?? null,
      text: payload,
    });
    cursor = payloadEnd;
  }

  if (!baselineSeen) {
    throw originalError('PRE_OKF_ORIGINAL_INVALID:order', 'the composite has no baseline section');
  }
  return { text, sections };
}

/**
 * The original that the next update must keep. A skill that already carries a
 * preserved original uses it; a build skill falls back to its build input.
 *
 * @param {{baselineSkill:string}} input
 * @returns {{exists:boolean, alias:string, text:string, path:string|null}}
 */
export function resolveBaselineOriginal({ baselineSkill }) {
  const preservedPath = join(baselineSkill, 'source/baseline/PRE-OKF-ORIGINAL.md');
  if (existsSync(preservedPath)) {
    return {
      exists: true,
      alias: readLedgerAlias(join(baselineSkill, 'source/baseline/pre-okf-original.json')),
      text: readFileSync(preservedPath, 'utf8'),
      path: preservedPath,
    };
  }
  const rootPath = join(baselineSkill, 'PRE-OKF-ORIGINAL.md');
  if (existsSync(rootPath)) {
    return {
      exists: true,
      alias: readLedgerAlias(join(baselineSkill, 'source/pre-okf-original.json')),
      text: readFileSync(rootPath, 'utf8'),
      path: rootPath,
    };
  }
  return { exists: false, alias: DEFAULT_BASELINE_ALIAS, text: '', path: null };
}

/**
 * Recover the revision sections already present in a baseline.
 *
 * A v2 root carries them directly. A legacy v1 update root is one revision when
 * a preserved original exists; when it does not, the root is the build input
 * and no revision has been applied yet.
 *
 * @param {{skillPath:string, rootText?:string, rootLedger?:object}} input
 * @returns {Array<{alias:string,text:string,date:string|null}>}
 */
export function collectPriorRevisions({ skillPath, rootText = null, rootLedger = null }) {
  const text = rootText ?? readOptionalText(join(skillPath, 'PRE-OKF-ORIGINAL.md'));
  const ledger = rootLedger ?? readOptionalJson(join(skillPath, 'source/pre-okf-original.json'));
  if (!text || !ledger) return [];
  if (ledger.schema === PRE_OKF_V2) {
    return splitPreOkfOriginalV2(text).sections
      .filter((section) => section.role === REVISION_ROLE)
      .map((section) => ({ alias: section.alias, text: section.text, date: section.date }));
  }
  const preserved = existsSync(join(skillPath, 'source/baseline/PRE-OKF-ORIGINAL.md'));
  if (!preserved) return [];
  return [{
    alias: ledger.source ?? DEFAULT_BASELINE_ALIAS,
    text: normalizeOriginalText(text),
    date: readRevisionLogDate(skillPath),
  }];
}

/**
 * Verify the v1 or v2 original pair and return verifier findings.
 *
 * v1 keeps its hash/byte/alias contract. v2 recomputes every section and the
 * composite, and checks a revision alias only when the dev alias map resolves
 * it; a migrated revision has no external alias left to consult.
 *
 * @param {{skillPath:string, sourceRoot?:string|null, aliases?:object|null}} input
 * @returns {string[]}
 */
export function verifyPreOkfOriginalPair({ skillPath, sourceRoot = null, aliases = null }) {
  const originalPath = join(skillPath, 'PRE-OKF-ORIGINAL.md');
  const ledgerPath = join(skillPath, 'source/pre-okf-original.json');
  const findings = [];
  if (!existsSync(originalPath)) findings.push('PRE_OKF_ORIGINAL_MISSING:file');
  if (!existsSync(ledgerPath)) findings.push('PRE_OKF_ORIGINAL_MISSING:ledger');
  if (findings.length > 0) return findings;

  const record = readOptionalJson(ledgerPath);
  if (record.schema === PRE_OKF_V1) return verifyV1({ skillPath, sourceRoot, aliases, record });
  if (record.schema === PRE_OKF_V2) return verifyV2({ skillPath, sourceRoot, aliases, record });
  return ['PRE_OKF_ORIGINAL_INVALID:schema'];
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function verifyV1({ skillPath, sourceRoot, aliases, record }) {
  const findings = [];
  const text = normalizeOriginalText(readFileSync(join(skillPath, 'PRE-OKF-ORIGINAL.md'), 'utf8'));
  const hash = sha256Text(text);
  if (record.sha256 !== hash) findings.push('PRE_OKF_ORIGINAL_DRIFT:local');
  if (record.bytes !== Buffer.byteLength(text, 'utf8')) findings.push('PRE_OKF_ORIGINAL_DRIFT:bytes');
  const alias = aliases?.[record.source];
  if (sourceRoot && aliases && !alias) findings.push('PRE_OKF_ORIGINAL_SOURCE_UNMAPPED');
  if (sourceRoot && alias) {
    const absolute = resolveSourcePath(sourceRoot, alias);
    if (!existsSync(absolute)) findings.push('PRE_OKF_ORIGINAL_SOURCE_MISSING');
    else if (sha256Text(normalizeOriginalText(readFileSync(absolute, 'utf8'))) !== hash) {
      findings.push('PRE_OKF_ORIGINAL_DRIFT:source');
    }
  }
  return findings;
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function verifyV2({ skillPath, sourceRoot, aliases, record }) {
  const findings = [];
  const text = normalizeOriginalText(readFileSync(join(skillPath, 'PRE-OKF-ORIGINAL.md'), 'utf8'));
  if (record.sha256 !== sha256Text(text)) findings.push('PRE_OKF_ORIGINAL_DRIFT:local');
  if (record.bytes !== Buffer.byteLength(text, 'utf8')) findings.push('PRE_OKF_ORIGINAL_DRIFT:bytes');

  const sources = Array.isArray(record.sources) ? record.sources : [];
  const baselineCount = sources.filter((source) => source.role === BASELINE_ROLE).length;
  const invalidRole = sources.find((source) => ![BASELINE_ROLE, REVISION_ROLE].includes(source.role));
  if (sources.length === 0 || baselineCount !== 1 || invalidRole || sources[0].role !== BASELINE_ROLE) {
    findings.push('PRE_OKF_ORIGINAL_INVALID:roles');
    return findings;
  }

  let sections;
  try {
    sections = splitPreOkfOriginalV2(text).sections;
  } catch (error) {
    findings.push(error.finding ?? 'PRE_OKF_ORIGINAL_INVALID:marker');
    return findings;
  }
  if (sections.length !== sources.length) {
    findings.push('PRE_OKF_ORIGINAL_INVALID:count');
    return findings;
  }

  for (const [index, source] of sources.entries()) {
    const section = sections[index];
    if (source.role !== section.role || source.alias !== section.alias) {
      findings.push('PRE_OKF_ORIGINAL_INVALID:section');
      continue;
    }
    if (source.sha256 !== section.sha256) findings.push(`PRE_OKF_ORIGINAL_DRIFT:${section.role}`);
    if (source.bytes !== section.bytes) findings.push('PRE_OKF_ORIGINAL_DRIFT:bytes');
    if ((source.date ?? null) !== section.date) findings.push('PRE_OKF_ORIGINAL_INVALID:date');
  }

  if (sourceRoot && aliases) {
    for (const section of sections.filter((entry) => entry.role === REVISION_ROLE)) {
      const alias = aliases[section.alias];
      if (!alias) continue;
      const absolute = resolveSourcePath(sourceRoot, alias);
      if (!existsSync(absolute)) {
        findings.push('PRE_OKF_ORIGINAL_SOURCE_MISSING');
      } else if (sha256Text(normalizeOriginalText(readFileSync(absolute, 'utf8'))) !== section.sha256) {
        findings.push('PRE_OKF_ORIGINAL_DRIFT:source');
      }
    }
  }
  return findings;
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function resolveSourcePath(sourceRoot, alias) {
  const expanded = fromHomeRelative(alias);
  return isAbsolute(expanded) ? expanded : join(sourceRoot, expanded);
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function readLedgerAlias(ledgerPath) {
  const record = readOptionalJson(ledgerPath);
  if (record?.schema === PRE_OKF_V1 && record.source) return record.source;
  if (record?.schema === PRE_OKF_V2 && record.sources?.[0]?.alias) return record.sources[0].alias;
  return DEFAULT_BASELINE_ALIAS;
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function readRevisionLogDate(skillPath) {
  const log = readOptionalJson(join(skillPath, 'source/revision/revision-log.json'));
  return typeof log?.date === 'string' ? log.date : null;
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function readOptionalText(path) {
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
}

// [::TICKET::] PX-464 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-464 --for-spec --no-implementation-order`.
function readOptionalJson(path) {
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, 'utf8'));
}
