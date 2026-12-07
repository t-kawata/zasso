'use strict';

/**
 * Find the residues that make a conver artifact specific to one workspace.
 *
 * conver ships one harness to every project, so an absorbed fix must not carry the
 * workspace it came from. The three prohibited shapes are a workspace path, a
 * workspace-only constant and a ticket key that this project does not own. A
 * canonical upstream source declaration is legitimate and is named in `allow`.
 *
 * The check reads the supplied files through `read`, so a caller can scan the
 * changed set without walking the tree. It reports one finding per line and never
 * throws on unreadable content.
 */

const HOST_WORKSPACES = 'gaia|crystal|doors|rtx|loom';
const HOST_PATH_PATTERN = new RegExp(
  `(?:^|[/\\\\\\s"'])shyme[/\\\\](${HOST_WORKSPACES})(?=[/\\\\\\s"']|$)`,
);
const HOST_CONSTANT_PATTERN = /contract-natlab-|\bNAT_LAB_[A-Z0-9_]*/;
const TICKET_KEY_PATTERN = /\b(?:P\d+-\d+|PX-\d+)\b/g;

/** Whether a value belongs to the supplied ticket-key collection. */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function isKnownTicketKey(ticketKeys, key) {
  if (ticketKeys instanceof Set) return ticketKeys.has(key);
  return Array.isArray(ticketKeys) && ticketKeys.includes(key);
}

/**
 * Report every host-specific residue in the supplied files.
 *
 * @param {{files:string[], read:function(string):string, allow?:string[], ticketKeys?:Set<string>|string[]}} input
 * @returns {Array<{file:string, line:number, problem:string}>}
 */
// [::TICKET::] PX-487 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-487 --for-spec --no-implementation-order`.
function findWorkspaceLeaks({ files = [], read, allow = [], ticketKeys = new Set() } = {}) {
  if (typeof read !== 'function') {
    throw new TypeError('genericity-check requires a read(file) function');
  }
  const allowedTokens = Array.isArray(allow) ? allow.filter((token) => typeof token === 'string' && token.length > 0) : [];
  const findings = [];

  for (const file of files) {
    const text = read(file);
    if (typeof text !== 'string') continue;
    text.split(/\r?\n/).forEach((rawLine, index) => {
      let line = rawLine;
      for (const token of allowedTokens) line = line.split(token).join('');

      const hostPath = HOST_PATH_PATTERN.exec(line);
      if (hostPath !== null) {
        findings.push({ file, line: index + 1, problem: 'names host workspace ' + hostPath[1] });
        return;
      }
      if (HOST_CONSTANT_PATTERN.test(line)) {
        findings.push({ file, line: index + 1, problem: 'names a host-only constant' });
        return;
      }
      TICKET_KEY_PATTERN.lastIndex = 0;
      const keys = line.match(TICKET_KEY_PATTERN) ?? [];
      const foreign = keys.find((key) => !isKnownTicketKey(ticketKeys, key));
      if (foreign !== undefined) {
        findings.push({
          file,
          line: index + 1,
          problem: 'names ticket key ' + foreign + ' that conver does not carry',
        });
      }
    });
  }

  return findings;
}

module.exports = { findWorkspaceLeaks };
