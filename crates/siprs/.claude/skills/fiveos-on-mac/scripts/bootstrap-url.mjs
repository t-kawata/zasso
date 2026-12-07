// Bootstrap short URL hydration.
//
// The URL is derived from recorded state. A stale console transcript or a
// hardcoded subnet is never a source. Missing state is an explicit repair.
//

export const BOOTSTRAP_URL_TOKEN = '{{BOOTSTRAP_SHORT_URL}}';
export const BOOTSTRAP_URL_UNRESOLVED = 'BOOTSTRAP_URL_UNRESOLVED';

/**
 * @param {object} state — the parsed state manifest
 * @returns {string} the stored or recomputed short URL
 */
export function resolveShortUrl(state) {
  const stored = state?.windows?.short_url;
  if (typeof stored === 'string' && stored.length > 0) return stored;
  const host = state?.network?.host_ip;
  const port = state?.windows?.payload_server_port ?? state?.windows?.payload_port;
  if (typeof host === 'string' && host.length > 0 && port !== undefined && port !== null) {
    return `http://${host}:${port}/b`;
  }
  throw new Error(BOOTSTRAP_URL_UNRESOLVED);
}

/**
 * Replace the bootstrap token or the legacy placeholder with the live URL.
 * The stderr transcript is not consulted: it is stale by construction.
 *
 * @param {object} gate
 * @param {string} _stderr — retained for signature compatibility; never parsed
 * @param {object} state
 * @returns {object}
 */
export function hydrateCommand(gate, _stderr, state) {
  if (!gate) return gate;
  const url = resolveShortUrl(state);
  return {
    ...gate,
    actions: gate.actions.map((action) => {
      const command = action.command ?? '';
      if (!command.includes(BOOTSTRAP_URL_TOKEN) && !command.includes('<port>')) return action;
      return { ...action, command: `iwr -UseBasicParsing ${url} | iex` };
    }),
  };
}
