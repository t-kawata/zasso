// Human Gate Protocol state machine and English gate card renderer.
//
// A human completion message is a trigger, never evidence. Only a zero return
// from the verification predicate advances the session.

export const GATE_STATES = Object.freeze(['AUTO', 'GATE_CARD', 'VERIFY', 'REINSTRUCT', 'RESUME', 'BLOCKED']);

/** Select the first pending id that still exists in the registry. */
export function selectPendingGate(pendingIds, registry) {
  for (const id of pendingIds) {
    const gate = registry.steps.find((step) => step.id === id);
    if (gate) return gate;
  }
  return null;
}

/** Classify how the skill should handle one gate. */
export function selectGateAction(gate) {
  if (!gate) return 'refused';
  if (gate.class === 'auto') return 'auto';
  return 'card';
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function formatMinutes(seconds) {
  const value = Math.max(1, Math.round(Number(seconds) / 60));
  return `${value} minute${value === 1 ? '' : 's'}`;
}

// [::TICKET::] PX-2 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-2 --for-spec --no-implementation-order`.
function renderActions(actions = []) {
  return actions.map((action, index) => {
    const lines = [`${index + 1}. ${action.en}`];
    if (action.command) lines.push(`   \`${action.command}\``);
    if (action.expected) lines.push(`   Expected: ${action.expected}`);
    return lines.join('\n');
  }).join('\n');
}

/**
 * Render the first instruction card. It contains every field the human needs.
 *
 * @param {{gate: object}} input
 * @returns {string}
 */
export function renderGateCard({ gate }) {
  const fallbacks = (gate.fallbacks ?? []).length > 0
    ? `\n**FALLBACK**\nIf this does not work, the skill can use: ${gate.fallbacks.join(', ')}.\n`
    : '';
  const safety = (gate.safety ?? []).length > 0
    ? `\n**SAFETY**\n${gate.safety.map((item) => `- ${item}`).join('\n')}\n`
    : '';
  return [
    `## Human step ${gate.id}: ${gate.title.en}`,
    '',
    '**WHY**',
    gate.why.en,
    '',
    '**DO THIS**',
    renderActions(gate.actions),
    '',
    '**I WILL CHECK**',
    `After you tell me it is done, I will run ${gate.verify.name} and trust only its result.`,
    '',
    `**TIME** About ${formatMinutes(gate.timeout_seconds)} for the human action.`,
    safety,
    fallbacks,
    '**DONE** When it is done, send "done". If it fails, send the error text.',
    '',
  ].join('\n');
}

/**
 * Render the re-instruction after a failed verification.
 *
 * @param {{gate: object, attempt: number, evidence: string, cause: string, action: string}} input
 * @returns {string}
 */
export function renderReinstruction({ gate, attempt, evidence, cause, action }) {
  const fallbacks = (gate.fallbacks ?? []).length > 0
    ? `\n**FALLBACK**\n${gate.fallbacks.join(', ')}\n`
    : '';
  return [
    `## Still not verified (${gate.id}, attempt ${attempt})`,
    '',
    '**WHAT I CHECKED**',
    evidence,
    '',
    '**LIKELY CAUSE**',
    cause,
    '',
    '**DO THIS NEXT**',
    action,
    '',
    '**I WILL CHECK**',
    `I will run ${gate.verify.name} again. Only a pass resumes the autonomous run.`,
    fallbacks,
    '**DONE** When it is done, send "done". If it fails again, send the error text.',
    '',
  ].join('\n');
}

/**
 * Apply one human message to a session.
 *
 * @param {object} session
 * @param {string} text
 * @param {{verify: (id: string) => Promise<number>}} hooks
 * @returns {Promise<object>}
 */
export async function onHumanMessage(session, text, { verify }) {
  if (session.state !== 'GATE_CARD' && session.state !== 'REINSTRUCT') return session;
  const status = await verify(session.gate.id);
  if (status === 0) {
    return { ...session, state: 'RESUME', lastVerify: 0 };
  }
  return {
    ...session,
    state: 'REINSTRUCT',
    lastVerify: status,
    gate: { ...session.gate, attempts: (session.gate.attempts ?? 0) + 1 },
  };
}

export function formatVerificationStatus(code) {
  if (code === 0) return 'passed';
  if (code === 2) return 'denied';
  if (code === 3) return 'pending';
  if (code === 4) return 'unknown';
  return 'error';
}
