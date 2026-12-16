/**
 * SYSTEM-DESIGN.md editing.
 *
 * Every edit is anchored to one ATX heading path. The editor computes an edit
 * plan without writing; the caller proves byte preservation and only then
 * commits through the workspace transaction. An ambiguous anchor is a refusal,
 * never a best guess.
 */

import { sha256Hex } from '../../workspacify-tree/lib/hash.mjs';

const HEADING_PATTERN = /^(#{1,6})\s+(.+?)\s*$/;

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function finding({ code, anchor, cause, fix, candidates = undefined }) {
  return {
    code,
    anchor,
    cause,
    fix,
    ...(candidates ? { candidates } : {}),
    rerun: 'node "$(git rev-parse --show-toplevel)/.claude/scripts/workspacify-expand/run.mjs plan',
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function lineStarts(sourceText) {
  const starts = [0];
  for (let index = 0; index < sourceText.length; index += 1) {
    if (sourceText[index] === '\n') starts.push(index + 1);
  }
  return starts;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function headingBodyEnd(headings, position, sourceLength) {
  return position + 1 < headings.length ? headings[position + 1].startOffset : sourceLength;
}

/**
 * Index every ATX heading with its line, offsets and body hash.
 *
 * @param {string} sourceText
 * @returns {{ headings: object[], duplicates: object[] }}
 */
export function buildHeadingIndex(sourceText) {
  const text = String(sourceText ?? '');
  const starts = lineStarts(text);
  const headings = [];
  for (let lineIndex = 0; lineIndex < starts.length; lineIndex += 1) {
    const startOffset = starts[lineIndex];
    const endOffset = lineIndex + 1 < starts.length ? starts[lineIndex + 1] - 1 : text.length;
    const line = text.slice(startOffset, endOffset);
    const match = HEADING_PATTERN.exec(line);
    if (!match) continue;
    headings.push({
      level: match[1].length,
      line: lineIndex + 1,
      title: match[2].trim(),
      path: match[2].trim(),
      startOffset,
      bodyStartOffset: Math.min(endOffset + 1, text.length),
      bodyEndOffset: text.length,
      bodyText: '',
      bodySha256: '',
    });
  }
  headings.forEach((heading, position) => {
    heading.bodyEndOffset = headingBodyEnd(headings, position, text.length);
    heading.bodyText = text.slice(heading.bodyStartOffset, heading.bodyEndOffset);
    heading.bodySha256 = sha256Hex(heading.bodyText);
  });
  const byPath = new Map();
  for (const heading of headings) {
    byPath.set(heading.path, [...(byPath.get(heading.path) ?? []), heading]);
  }
  const duplicates = [...byPath.entries()]
    .filter(([, entries]) => entries.length > 1)
    .map(([path, entries]) => ({ path, lines: entries.map((entry) => entry.line) }));
  return { headings, duplicates };
}

/**
 * Resolve an anchor to exactly one heading.
 *
 * @param {{ headings: object[] }} index
 * @param {string} anchor
 * @returns {{ ok: boolean, heading?: object, code?: string, candidates?: object[] }}
 */
export function resolveAnchor(index, anchor) {
  const wanted = String(anchor ?? '').trim();
  const matches = (index.headings ?? []).filter((heading) => heading.path === wanted);
  if (matches.length === 1) return { ok: true, heading: matches[0] };
  if (matches.length === 0) {
    return {
      ok: false,
      code: 'ANCHOR_NOT_FOUND',
      candidates: [],
      fix: 'use an existing heading path',
    };
  }
  return {
    ok: false,
    code: 'ANCHOR_AMBIGUOUS',
    candidates: matches.map((heading) => ({ line: heading.line, headingPath: heading.path, level: heading.level })),
    fix: 'rename to a unique heading path or use a hierarchical anchor',
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function appendedContent(content) {
  return `${String(content).trimEnd()}\n\n`;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function insertedContent(content) {
  return `${String(content).trimEnd()}\n`;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function replacementContent(content) {
  return `\n${String(content).trimEnd()}\n\n`;
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function buildEdit(change, heading) {
  if (change.mode === 'append') {
    return {
      anchor: change.anchor,
      mode: change.mode,
      startOffset: heading.bodyEndOffset,
      endOffset: heading.bodyEndOffset,
      insertedText: appendedContent(change.content),
    };
  }
  if (change.mode === 'insert_after') {
    return {
      anchor: change.anchor,
      mode: change.mode,
      startOffset: heading.bodyStartOffset,
      endOffset: heading.bodyStartOffset,
      insertedText: insertedContent(change.content),
    };
  }
  if (change.mode === 'create_section') {
    const level = change.level ?? 2;
    return {
      anchor: change.anchor,
      mode: change.mode,
      startOffset: heading.bodyEndOffset,
      endOffset: heading.bodyEndOffset,
      insertedText: `\n${'#'.repeat(level)} ${change.heading}\n\n${String(change.content).trimEnd()}\n\n`,
      addedHeadingPath: change.heading,
      addedHeadingLevel: level,
    };
  }
  return {
    anchor: change.anchor,
    mode: change.mode,
    startOffset: heading.bodyStartOffset,
    endOffset: heading.bodyEndOffset,
    insertedText: replacementContent(change.content),
  };
}

/**
 * Compute an edit plan. Nothing is written.
 *
 * @param {{ sourceText: string, designChanges: object[] }} input
 * @returns {{ ok: boolean, edits: object[], editedText?: string, findings: object[] }}
 */
export function planSpecEdits({ sourceText, designChanges }) {
  const index = buildHeadingIndex(sourceText);
  const findings = [];
  const edits = [];
  const newHeadings = new Set();
  for (const change of designChanges ?? []) {
    if (change.mode === 'create_section') {
      const heading = typeof change.heading === 'string' ? change.heading.trim() : '';
      const level = change.level ?? 2;
      if (heading === '' || !Number.isInteger(level) || level < 1 || level > 6) {
        findings.push(finding({
          code: 'REQUEST_INVALID',
          anchor: change.anchor,
          cause: 'create_section requires a non-empty heading and a level from 1 to 6',
          fix: 'supply heading and level',
        }));
        continue;
      }
      if (index.headings.some((entry) => entry.path === heading) || newHeadings.has(heading)) {
        findings.push(finding({
          code: 'HEADING_EXISTS',
          anchor: change.anchor,
          cause: `heading already exists: ${heading}`,
          fix: 'choose a heading title that does not exist in the document or in this request',
        }));
        continue;
      }
      newHeadings.add(heading);
    }
    const resolved = resolveAnchor(index, change.anchor);
    if (!resolved.ok) {
      findings.push(finding({
        code: resolved.code,
        anchor: change.anchor,
        cause: resolved.code === 'ANCHOR_AMBIGUOUS' ? 'anchor matches more than one heading' : 'anchor matches no heading',
        fix: resolved.fix,
        candidates: resolved.candidates,
      }));
      continue;
    }
    if (change.mode === 'replace_section' && change.expected_section_sha256 !== resolved.heading.bodySha256) {
      findings.push(finding({
        code: 'SECTION_HASH_MISMATCH',
        anchor: change.anchor,
        cause: 'the section body differs from the declared expected hash',
        fix: 'set expected_section_sha256 to the current body hash',
      }));
      continue;
    }
    edits.push(buildEdit(change, resolved.heading));
  }
  if (findings.length > 0) {
    return { ok: false, edits: [], findings };
  }
  return {
    ok: true,
    edits,
    editedText: applyEdits(sourceText, edits),
    findings: [],
  };
}

// [::TICKET::] PX-463 changes.
// [::TICKET::] PX-463 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-463 --for-spec --no-implementation-order`.
function applyEdits(sourceText, edits) {
  const ordered = [...edits].sort((left, right) => right.startOffset - left.startOffset);
  let edited = sourceText;
  for (const edit of ordered) {
    edited = `${edited.slice(0, edit.startOffset)}${edit.insertedText}${edited.slice(edit.endOffset)}`;
  }
  return edited;
}

/**
 * Prove that an edited text is exactly the original plus the declared edits.
 *
 * @param {{ originalText: string, editedText: string, edits: object[] }} input
 * @returns {{ ok: boolean, findings: object[] }}
 */
export function verifyEditedSpec({ originalText, editedText, edits }) {
  const findings = [];
  if (applyEdits(originalText, edits) !== editedText) {
    findings.push(finding({
      code: 'EDIT_RECONSTRUCTION_MISMATCH',
      anchor: null,
      cause: 'edited text is not the original plus the declared edits',
      fix: 'recompute the edit plan; do not hand-edit the specification',
    }));
  }
  const before = buildHeadingIndex(originalText).headings.map((heading) => ({ level: heading.level, path: heading.path }));
  const after = buildHeadingIndex(editedText).headings.map((heading) => ({ level: heading.level, path: heading.path }));
  const expectedAdded = (edits ?? [])
    .filter((edit) => edit.mode === 'create_section')
    .map((edit) => ({ level: edit.addedHeadingLevel, path: edit.addedHeadingPath }));
  let cursor = 0;
  const unexpected = [];
  for (const heading of after) {
    if (cursor < before.length && heading.level === before[cursor].level && heading.path === before[cursor].path) {
      cursor += 1;
    } else {
      unexpected.push(heading);
    }
  }
  const keyOf = (heading) => `${heading.level}:${heading.path}`;
  const observedAdded = unexpected.map(keyOf).sort();
  const declaredAdded = expectedAdded.map(keyOf).sort();
  const addedMatches = observedAdded.length === declaredAdded.length
    && observedAdded.every((key, index) => key === declaredAdded[index]);
  if (cursor !== before.length || !addedMatches) {
    findings.push(finding({
      code: 'HEADING_SET_CHANGED',
      anchor: null,
      cause: 'an edit added, removed, reordered or re-leveled a heading that the plan did not declare',
      fix: 'declare every new heading with create_section; never edit an existing heading line',
    }));
  }
  return { ok: findings.length === 0, findings };
}
