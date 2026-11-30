// @verifies C002
// @verifies C002/precondition
// @verifies C002/postcondition
// @verifies C002/invariant
// [::TICKET::] PX-463 changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { sha256Hex } from '../../../.claude/scripts/workspacify-tree/lib/hash.mjs';
import {
  buildHeadingIndex,
  planSpecEdits,
  resolveAnchor,
  verifyEditedSpec,
} from '../../../.claude/scripts/workspacify-expand/lib/spec-editor.mjs';
import { makeSpec } from '../helpers/fixtures.mjs';

const DUPLICATE_SPEC = ['# Demo', '', '## 1. A', '', 'alpha', '', '## 1. A', '', 'beta', ''].join('\n');

test('C002 buildHeadingIndex records heading paths, lines and body hashes', () => {
  const index = buildHeadingIndex(makeSpec());
  const heading = index.headings.find((entry) => entry.path === '2. Interfaces');
  assert.equal(heading.level, 2);
  assert.equal(heading.line, 7);
  assert.match(heading.bodyText, /Interface requirements\./);
  assert.equal(heading.bodySha256, sha256Hex(heading.bodyText));
});

test('C002 resolveAnchor reports every candidate when an anchor is ambiguous', () => {
  const index = buildHeadingIndex(DUPLICATE_SPEC);
  const resolved = resolveAnchor(index, '1. A');
  assert.equal(resolved.ok, false);
  assert.equal(resolved.code, 'ANCHOR_AMBIGUOUS');
  assert.deepEqual(resolved.candidates.map((candidate) => candidate.line), [3, 7]);
  assert.deepEqual(resolved.candidates.map((candidate) => candidate.headingPath), ['1. A', '1. A']);
});

test('C002 a missing anchor names the requested path and produces no edited text', () => {
  const plan = planSpecEdits({
    sourceText: makeSpec(),
    designChanges: [{ anchor: '9.9 Absent', mode: 'append', content: 'x' }],
  });
  assert.equal(plan.ok, false);
  assert.equal(plan.findings[0].code, 'ANCHOR_NOT_FOUND');
  assert.equal(plan.findings[0].anchor, '9.9 Absent');
  assert.equal(plan.editedText, undefined);
});

test('C002 append preserves every byte outside the insertion and reconstructs', () => {
  const sourceText = makeSpec();
  const plan = planSpecEdits({
    sourceText,
    designChanges: [{ anchor: '2. Interfaces', mode: 'append', content: 'New interface requirement.\n' }],
  });
  assert.equal(plan.ok, true);
  const edit = plan.edits[0];
  assert.equal(edit.mode, 'append');
  assert.equal(plan.editedText.slice(0, edit.startOffset), sourceText.slice(0, edit.startOffset));
  assert.equal(
    plan.editedText.slice(edit.startOffset + edit.insertedText.length),
    sourceText.slice(edit.endOffset),
  );
  assert.match(plan.editedText, /New interface requirement\./);
  const verified = verifyEditedSpec({ originalText: sourceText, editedText: plan.editedText, edits: plan.edits });
  assert.equal(verified.ok, true);
});

test('C002 insert_after places content immediately after the heading', () => {
  const sourceText = makeSpec();
  const plan = planSpecEdits({
    sourceText,
    designChanges: [{ anchor: '1. Overview', mode: 'insert_after', content: 'Inserted line.\n' }],
  });
  assert.equal(plan.ok, true);
  assert.ok(plan.editedText.indexOf('Inserted line.') < plan.editedText.indexOf('Initial overview.'));
});

test('C002 replace_section requires the current body hash and keeps the heading', () => {
  const sourceText = makeSpec();
  const heading = buildHeadingIndex(sourceText).headings.find((entry) => entry.path === '3. Data');
  const replaced = planSpecEdits({
    sourceText,
    designChanges: [{
      anchor: '3. Data',
      mode: 'replace_section',
      content: 'Revised data text.\n',
      expected_section_sha256: heading.bodySha256,
    }],
  });
  assert.equal(replaced.ok, true);
  assert.match(replaced.editedText, /## 3\. Data/);
  assert.match(replaced.editedText, /Revised data text\./);
  assert.equal(
    verifyEditedSpec({ originalText: sourceText, editedText: replaced.editedText, edits: replaced.edits }).ok,
    true,
  );

  const mismatch = planSpecEdits({
    sourceText,
    designChanges: [{
      anchor: '3. Data',
      mode: 'replace_section',
      content: 'Revised data text.\n',
      expected_section_sha256: 'deadbeef',
    }],
  });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.findings[0].code, 'SECTION_HASH_MISMATCH');
  assert.match(mismatch.findings[0].fix, /set expected_section_sha256 to the current body hash/);
});

test('C002 duplicate headings are visible before editing', () => {
  const index = buildHeadingIndex(DUPLICATE_SPEC);
  assert.equal(index.headings.length, 3);
  assert.equal(index.duplicates.length, 1);
  assert.equal(index.duplicates[0].path, '1. A');
});

test('C002 create_section inserts a declared heading and preserves every other byte', () => {
  const sourceText = makeSpec();
  const plan = planSpecEdits({
    sourceText,
    designChanges: [{
      anchor: '2. Interfaces',
      mode: 'create_section',
      heading: '2.2 Observability',
      level: 3,
      content: 'Every interface emits a trace.\n',
    }],
  });
  assert.equal(plan.ok, true);
  const edit = plan.edits[0];
  assert.equal(edit.mode, 'create_section');
  assert.equal(plan.editedText.slice(0, edit.startOffset), sourceText.slice(0, edit.startOffset));
  assert.equal(
    plan.editedText.slice(edit.startOffset + edit.insertedText.length),
    sourceText.slice(edit.startOffset),
  );
  const added = buildHeadingIndex(plan.editedText).headings.find((entry) => entry.path === '2.2 Observability');
  assert.equal(added.level, 3);
  assert.equal(verifyEditedSpec({ originalText: sourceText, editedText: plan.editedText, edits: plan.edits }).ok, true);
});

test('C002 create_section refuses a duplicate heading and an invalid level', () => {
  const duplicate = planSpecEdits({
    sourceText: makeSpec(),
    designChanges: [{ anchor: '2. Interfaces', mode: 'create_section', heading: '3. Data', level: 3, content: 'x\n' }],
  });
  assert.equal(duplicate.ok, false);
  assert.equal(duplicate.findings[0].code, 'HEADING_EXISTS');

  const level = planSpecEdits({
    sourceText: makeSpec(),
    designChanges: [{ anchor: '2. Interfaces', mode: 'create_section', heading: '2.2 X', level: 7, content: 'x\n' }],
  });
  assert.equal(level.ok, false);
  assert.equal(level.findings[0].code, 'REQUEST_INVALID');
});
