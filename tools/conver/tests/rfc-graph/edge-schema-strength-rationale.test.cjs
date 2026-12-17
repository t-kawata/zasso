'use strict';
// @verifies C003

/**
 * A soft dependency edge may record why it is soft. The schema names exactly
 * one optional non-empty string property and keeps its closed attribute set.
 */

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { validateAgainstSchema } = require('../../.claude/scripts/rfc-graph/schema/validate.js');

const PROJECT_ROOT = path.resolve(__dirname, '../..');
const WORKSPACE_ROOT = path.resolve(PROJECT_ROOT, '../..');
const SCHEMA_DIR = path.resolve(__dirname, '../../.claude/scripts/rfc-graph/schema');
const COMMAND_PATH = path.join(PROJECT_ROOT, '.claude/commands/graphify-rfc.md');

// [::TICKET::] PX-525 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-525 --for-spec --no-implementation-order`.
function edge(attributes) {
  return {
    from: 'N0001',
    to: 'N0002',
    type: 'depends_on',
    attributes,
    contracts: [{
      id: 'C001',
      precondition: 'the precondition',
      postcondition: 'the postcondition',
      invariant: 'the invariant',
    }],
  };
}

test('a soft edge may carry a non-empty strengthRationale', () => {
  const result = validateAgainstSchema(
    edge({ strength: 'soft', bidirectional: false, strengthRationale: 'cycle demotion' }),
    'edge.schema.json',
    SCHEMA_DIR,
  );
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test('required attributes stay required and the rationale stays non-empty', () => {
  assert.equal(validateAgainstSchema(edge({ strength: 'hard', bidirectional: false }), 'edge.schema.json', SCHEMA_DIR).valid, true);
  assert.equal(validateAgainstSchema(edge({ strength: 'hard' }), 'edge.schema.json', SCHEMA_DIR).valid, false);
  assert.equal(
    validateAgainstSchema(edge({ strength: 'soft', bidirectional: false, strengthRationale: '' }), 'edge.schema.json', SCHEMA_DIR).valid,
    false,
  );
});

test('an undeclared attribute is still refused', () => {
  assert.equal(
    validateAgainstSchema(edge({ strength: 'soft', bidirectional: false, rationale: 'cycle demotion' }), 'edge.schema.json', SCHEMA_DIR).valid,
    false,
  );
});

test('the schema and command copies agree and the frozen digest follows the command', async () => {
  const schemas = [
    path.join(PROJECT_ROOT, '.claude/scripts/rfc-graph/schema/edge.schema.json'),
    path.join(WORKSPACE_ROOT, '.claude/scripts/rfc-graph/schema/edge.schema.json'),
    path.join(WORKSPACE_ROOT, 'crates/siprs/.claude/scripts/rfc-graph/schema/edge.schema.json'),
  ];
  const schemaTexts = schemas.map((file) => fs.readFileSync(file, 'utf8'));
  for (const text of schemaTexts) {
    assert.match(text, /"strengthRationale"/);
  }
  assert.equal(new Set(schemaTexts).size, 1);

  const commands = [
    COMMAND_PATH,
    path.join(WORKSPACE_ROOT, '.claude/commands/graphify-rfc.md'),
    path.join(WORKSPACE_ROOT, 'crates/siprs/.claude/commands/graphify-rfc.md'),
  ];
  const commandTexts = commands.map((file) => fs.readFileSync(file, 'utf8'));
  for (const text of commandTexts) {
    assert.match(text, /optional `strengthRationale` = non-empty string/);
  }
  assert.equal(new Set(commandTexts).size, 1);

  const { digestCommandFiles } = await import('../../.claude/scripts/workspacify-reverse/lib/command-file-digest.mjs');
  const current = digestCommandFiles(PROJECT_ROOT)['graphify-rfc'];
  const baseline = JSON.parse(
    fs.readFileSync(path.join(PROJECT_ROOT, 'tests/workspacify-tree/baselines/manifest-hashes.json'), 'utf8'),
  ).commandFileDigests['graphify-rfc'];
  assert.equal(baseline.documentDigest, current.documentDigest);
});
