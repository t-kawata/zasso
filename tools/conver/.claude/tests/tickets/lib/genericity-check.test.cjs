'use strict';

/**
 * A conver artifact must serve every project, so it can name no project.
 *
 * The absorption of another workspace's fixes must not carry that workspace's paths,
 * names or ticket keys into conver. A canonical upstream source declaration is the one
 * legitimate host path, and it is named explicitly in the allowlist.
 *
 * @verifies C015
 */

const { describe, test } = require('node:test');
const assert = require('node:assert');

const { findWorkspaceLeaks } = require('../../../scripts/tickets/lib/genericity-check.js');

const TICKET_KEYS = new Set(['PX-487', 'PX-488', 'PX-231', 'P27-1']);

// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function leaksOf(content, options = {}) {
  return findWorkspaceLeaks({
    files: ['scripts/example.js'],
    read: () => content,
    ticketKeys: TICKET_KEYS,
    allow: options.allow ?? [],
  });
}

describe('genericity check', () => {
  test('rejects a host workspace path', () => {
    const findings = leaksOf("const root = '~/shyme/doors/.claude';\n");
    assert.equal(findings.length, 1);
    assert.match(findings[0].problem, /doors/);
  });

  test('rejects a host absolute path', () => {
    const absolutePath = ["", "Users", "someone", "shyme", "rtx", ".claude"].join("/");
    const findings = leaksOf(`const root = '${absolutePath}';\n`);
    assert.equal(findings.length, 1);
    assert.match(findings[0].problem, /rtx/);
  });

  test('rejects a host-only contract prefix', () => {
    const findings = leaksOf("const prefix = 'contract-natlab-';\n");
    assert.equal(findings.length, 1);
  });

  test('rejects a ticket key that conver does not carry', () => {
    const findings = leaksOf('// [::TICKET::] P2-13 changes.\n');
    assert.equal(findings.length, 1);
    assert.match(findings[0].problem, /P2-13/);
  });

  test('accepts conver ticket keys', () => {
    assert.deepStrictEqual(leaksOf('// [::TICKET::] PX-487 changes.\n'), []);
  });

  test('accepts an explicitly allowed canonical source declaration', () => {
    const findings = leaksOf(
      '{"source":"~/shyme/gaia/docs/fiveos"}\n',
      { allow: ['~/shyme/gaia/docs/fiveos'] },
    );
    assert.deepStrictEqual(findings, []);
  });
});
