// Coarse mode dispatch for the fiveos-on-mac skill.
//
// Arguments select a mode only. Task detail belongs in the sentence after the
// first newline, never in the mode token.

export const MODES = Object.freeze(['up', 'down', 'test', 'status', 'operate']);

/**
 * Parse the invocation line and the optional request block.
 *
 * @param {string} raw
 * @returns {{mode?: string, request: string, error?: string}}
 */
export function parseInvocation(raw) {
// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
  const [firstLine = '', ...rest] = String(raw ?? '').split('\n');
  const tokens = firstLine.trim().split(/\s+/).filter(Boolean);
  const request = rest.join('\n').trim();
  if (tokens.length === 0) {
    return { mode: 'status', request };
  }
  if (tokens.length > 1 || !MODES.includes(tokens[0])) {
    return { request, error: 'USAGE', tokens };
  }
  return { mode: tokens[0], request };
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  const parsed = parseInvocation(process.argv.slice(2).join(' '));
  process.stdout.write(`${JSON.stringify(parsed)}\n`);
  if (parsed.error) process.exitCode = 2;
}
