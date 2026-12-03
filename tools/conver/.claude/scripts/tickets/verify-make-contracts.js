#!/usr/bin/env node

/**
 * verify-make-contracts.js — Verify make-stage contract consistency (Gate M)
 *
 * Usage: node verify-make-contracts.js --ticket-key=<PX-id> --tickets=<path>
 *
 * Verifies:
 * 1. All contract preconditions appear in testUnit or testIntegration
 * 2. All contract postconditions appear in testUnit or testIntegration
 * 3. All invariants appear in testUnit or testIntegration
 * 4. testExceptions entries have proper justification
 *
 * Exits 0 on pass, 1 on failure. 3-line error template on stderr.
 *
 * [::TICKET::] PX-69: Gate L1 + Gate M
 */

const fs = require('fs');
const path = require('path');
const { mentions } = require('./lib/asset-coverage.js');
const {
  reportMode,
  gateRerun,
  gateFinding,
  emitGateReport,
  patchRoute,
} = require('./lib/gate-report.js');

const GATE_NAME = 'verify-make-contracts';

// [::TICKET::] PX-69, PX-70, PX-71 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-69|PX-70|PX-71) --for-spec --no-implementation-order`.
function parseArgs() {
  const args = process.argv.slice(2);
  let ticketKey, ticketsPath;
  for (const a of args) {
    if (a.startsWith('--ticket-key=')) ticketKey = a.slice('--ticket-key='.length);
    if (a.startsWith('--tickets=')) ticketsPath = path.resolve(a.slice('--tickets='.length));
  }
  if (!ticketKey || !ticketsPath) {
    console.error('[ERROR] --ticket-key=<PX-id> and --tickets=<path> are required');
    console.error('Cause: Missing arguments');
    console.error('Action: Provide both --ticket-key and --tickets paths');
    process.exit(1);
  }
  return { ticketKey, ticketsPath };
}

/**
 * Verify make-stage contract consistency for a single ticket
 * @param {object} ticket — Ticket object with contracts, testUnit, testExceptions
 * @returns {Array<{ticket: number, contract: string|null, detail: string}>}
 */
// [::TICKET::] PX-69, PX-70, PX-71, PX-73 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-69|PX-70|PX-71|PX-73) --for-spec --no-implementation-order`.
// [::TICKET::] PX-330 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-330 --for-spec --no-implementation-order`.
function verifyMakeContracts(ticket) {
  const errors = [];
  const contracts = ticket.contracts || [];
  const testUnit = ticket.testUnit || [];
  const testIntegration = ticket.testIntegration || [];
  const testExceptions = ticket.testExceptions || [];

  // Gate M: reject empty contracts — contracts must be defined before make can complete
  // [::TICKET::] PX-73: C005 — verify-make-contracts.js rejects empty contracts
  if (contracts.length === 0) {
    errors.push({ ticket: ticket.id, contract: null, detail: 'contracts array is empty — contracts must be defined before make can complete' });
    return errors;
  }

  const utText = [...testUnit, ...testIntegration].join(' ').toLowerCase();
  /** The contract key terms the test plan must mention (same rule as the check itself). */
  const missingTerms = (text, written) => String(text).toLowerCase().split(/\s+/).filter(w => w.length > 3 && !written.includes(w));

  for (const c of contracts) {
    // Check 1: precondition in testUnit
    if (c.precondition && c.precondition.length > 0) {
      const preLower = c.precondition.toLowerCase();
      const preWords = preLower.split(/\s+/).filter(w => w.length > 3);
      const found = preWords.some(w => utText.includes(w));
      if (!found && preWords.length > 0) {
        errors.push({ ticket: ticket.id, contract: c.id, terms: missingTerms(c.precondition, utText), detail: 'precondition "' + c.precondition + '" not found in testUnit or testIntegration (key terms not found: ' + missingTerms(c.precondition, utText).join(', ') + ')' });
      }
    }
    // Check 2: postcondition in testUnit
    if (c.postcondition && c.postcondition.length > 0) {
      const postLower = c.postcondition.toLowerCase();
      const postWords = postLower.split(/\s+/).filter(w => w.length > 3);
      const found = postWords.some(w => utText.includes(w));
      if (!found && postWords.length > 0) {
        errors.push({ ticket: ticket.id, contract: c.id, terms: missingTerms(c.postcondition, utText), detail: 'postcondition "' + c.postcondition + '" not found in testUnit or testIntegration (key terms not found: ' + missingTerms(c.postcondition, utText).join(', ') + ')' });
      }
    }
    // Check 3: invariant in testUnit
    if (c.invariant && c.invariant.length > 0) {
      const invLower = c.invariant.toLowerCase();
      const invWords = invLower.split(/\s+/).filter(w => w.length > 3);
      const found = invWords.some(w => utText.includes(w));
      if (!found && invWords.length > 0) {
        errors.push({ ticket: ticket.id, contract: c.id, terms: missingTerms(c.invariant, utText), detail: 'invariant "' + c.invariant + '" not found in testUnit or testIntegration (key terms not found: ' + missingTerms(c.invariant, utText).join(', ') + ')' });
      }
    }
  }

  // Check 4: testExceptions justification
  for (const ex of testExceptions) {
    const hasReason = /テスト不能|cannot test|impossible to test|not testable/i.test(ex);
    const isNotDefect = /設計欠陥|design defect|architectural defect|not a defect/i.test(ex);
    if (!hasReason || !isNotDefect) {
      errors.push({
        ticket: ticket.id,
        contract: null,
        detail: 'testException lacks justification: "' + (ex.substring(0, 60)) + '..."'
      });
    }
  }

  return errors;
}

/**
 * Build the 3-line [ERROR]/Cause/Action template for a testException
 * justification failure.
 *
 * The Cause line states why the gate exists: the supreme law treats a
 * deterministic yet fundamentally untestable item as a design defect to
 * redesign, not a testing gap to exempt. The Action line names what is
 * prohibited: a testException must never be used to exempt a design defect.
 *
 * @param {{ticket: number, detail: string}} err — testException error object
 * @returns {string[]} — [errorLine, causeLine, actionLine]
 */
// [::TICKET::] PX-69, PX-84, PX-123, PX-124, PX-127, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-69|PX-84|PX-123|PX-124|PX-127|PX-484) --for-spec --no-implementation-order`.
function buildTestExceptionErrorLines(err) {
  return [
    '[ERROR] Ticket ' + err.ticket + ': ' + err.detail,
    'Cause: The supreme law treats a deterministic yet fundamentally untestable item as a design defect to redesign, not a testing gap to exempt. This check rejects testExceptions that do not prove the item is untestable for a non-defect reason (external dependency, non-determinism, E2E/manual).',
    'Action: Rewrite the testException to state (1) why the item cannot be tested and (2) that it is not a design defect ("not a design defect" / "not an architectural defect"). Using a testException to exempt a design defect is prohibited — redesign the item to be testable.',
    'Recheck: rerun verify-make-contracts; the testException justification passes and the contract remains covered.'
  ];
}

/**
 * The contract ids absent from the test plan.
 *
 * The existing check is a keyword overlap: one shared word passes a contract.
 * Report mode requires the contract id itself in testUnit or testIntegration.
 *
 * @param {object} ticket
 * @param {string} ticketKey
 * @param {string} ticketsPath
 * @returns {object[]}
 */
// [::TICKET::] PX-398 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-398 --for-spec --no-implementation-order`.
function findMakeContractIdGaps(ticket, ticketKey, ticketsPath) {
  const testText = [...(ticket.testUnit || []), ...(ticket.testIntegration || [])].join('\n');
  const rerun = gateRerun(GATE_NAME, ticketKey, ticketsPath);

  return (ticket.contracts || [])
    .filter((contract) => !mentions(testText, contract.id))
    .map((contract) => {
      const asset = ticketKey + '/' + contract.id;
      return gateFinding({
        code: 'CONTRACT_TEST_MISSING',
        asset,
        problem: 'contract ' + contract.id + ' is absent from testUnit and testIntegration',
        rerun,
        fix: patchRoute({
          ticketsPath,
          ticketKey,
          field: 'testUnit',
          asset,
          instruction: 'Add a testUnit or testIntegration entry that names ' + contract.id,
        }),
      });
    });
}

/**
 * The existing keyword-check errors as report findings.
 *
 * @param {object} ticket
 * @param {string} ticketKey
 * @param {string} ticketsPath
 * @returns {object[]}
 */
// [::TICKET::] PX-398 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-398 --for-spec --no-implementation-order`.
function findMakeContractElementGaps(ticket, ticketKey, ticketsPath) {
  const rerun = gateRerun(GATE_NAME, ticketKey, ticketsPath);

  return verifyMakeContracts(ticket).map((error) => {
    const contractId = error.contract ?? 'contracts';
    const asset = ticketKey + '/' + contractId;
    return gateFinding({
      code: 'CONTRACT_ELEMENT_UNTRANSLATED',
      asset,
      problem: error.detail,
      rerun,
      fix: patchRoute({
        ticketsPath,
        ticketKey,
        field: 'testUnit',
        asset,
        instruction: 'Add a test-plan entry that names the contract clause reported above',
      }),
    });
  });
}

// [::TICKET::] PX-69, PX-70, PX-71, PX-84, PX-85, PX-86, PX-87, PX-89, PX-123, PX-124, PX-127, PX-398, PX-484 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=(PX-69|PX-70|PX-71|PX-84|PX-85|PX-86|PX-87|PX-89|PX-123|PX-124|PX-127|PX-398|PX-484) --for-spec --no-implementation-order`.
function main() {
  const { ticketKey, ticketsPath } = parseArgs();

  if (!fs.existsSync(ticketsPath)) {
    console.error('[ERROR] Tickets.json not found: ' + ticketsPath);
    process.exit(2);
  }

  const ticketsData = JSON.parse(fs.readFileSync(ticketsPath, 'utf8'));
  // Parse ticket key: PX-{id} or P{phase}-{id}
  const pxMatch = ticketKey.match(/^PX-(\d+)$/);
  const pMatch = ticketKey.match(/^P(\d+)-(\d+)$/);
  let targetPhaseId, targetId;
  if (pxMatch) {
    targetPhaseId = -1;
    targetId = parseInt(pxMatch[1], 10);
  } else if (pMatch) {
    targetPhaseId = parseInt(pMatch[1], 10);
    targetId = parseInt(pMatch[2], 10);
  } else {
    console.error('[ERROR] Invalid ticket key format: ' + ticketKey);
    process.exit(1);
  }

  // Find the ticket across all phases
  let targetTicket = null;
  for (const phase of ticketsData.phases) {
    if (phase.tickets) {
      for (const t of phase.tickets) {
        if (t.id === targetId && (t.phaseId === targetPhaseId)) {
          targetTicket = t;
          break;
        }
      }
    }
    if (targetTicket) break;
  }

  if (!targetTicket) {
    console.error('[ERROR] Ticket ' + ticketKey + ' not found');
    process.exit(1);
  }

  if (reportMode()) {
    emitGateReport({
      gate: GATE_NAME,
      ticketKey,
      findings: [
        ...findMakeContractIdGaps(targetTicket, ticketKey, ticketsPath),
        ...findMakeContractElementGaps(targetTicket, ticketKey, ticketsPath),
      ],
    });
    process.exit(0);
  }

  const errors = verifyMakeContracts(targetTicket);
  if (errors.length > 0) {
    for (const err of errors) {
      const isTestException = err.detail && err.detail.includes('testException');
      const isEmptyContract = err.contract === null && err.detail && err.detail.includes('empty');
      if (isEmptyContract) {
        console.error('[ERROR] Ticket ' + err.ticket + ': ' + err.detail);
        console.error('Cause: No contracts defined for this ticket');
        console.error('Why: the make stage requires a testable contract before implementation starts.');
        console.error('Action: Define at least one contract with pre/post/invariant before proceeding');
        console.error('Recheck: rerun verify-make-contracts; the ticket carries at least one contract and every clause is covered.');
      } else if (isTestException) {
        for (const line of buildTestExceptionErrorLines(err)) {
          console.error(line);
        }
      } else {
        console.error('[ERROR] Ticket ' + err.ticket + (err.contract ? ' contract ' + err.contract : '') + ': ' + err.detail);
        const elem = err.detail && err.detail.includes('precondition') ? 'precondition' : err.detail && err.detail.includes('postcondition') ? 'postcondition' : 'invariant';
        console.error('Cause: Contract ' + elem + ' not covered by test plan');
        const terms = Array.isArray(err.terms) ? err.terms : [];
        console.error('Action: Add a testUnit entry that mentions: ' + (terms.length > 0 ? terms.join(', ') : 'the contract\'s ' + elem + ' text'));
        console.error('Why: Gate M proves that every contract clause was translated into executable test code before implementation starts.');
        console.error('Recheck: rerun verify-make-contracts; the named clause is found in testUnit or testIntegration.');
      }
    }
    process.exit(1);
  }

  console.log(JSON.stringify({ ok: true, ticket: ticketKey }));
  process.exit(0);
}

if (require.main === module) main();
module.exports = {
  verifyMakeContracts,
  buildTestExceptionErrorLines,
  findMakeContractIdGaps,
  findMakeContractElementGaps,
};
