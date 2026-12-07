// Verify one human answer for the active gate.
//
// The caller never trusts the human text; only the gate predicate decides.

import { appendRunLog } from './run-log.mjs';

export function classifyAnswer(status, attempts, fallbacks) {
  if (status === 0) return 'resume';
  if (status === 2 || status === 4) return 'block';
  if (attempts >= 3 && fallbacks > 0) return 'fallback';
  return 'reinstruct';
}

export async function onHumanMessage(session, text, { verify }) {
  if (!session || !['GATE_CARD', 'REINSTRUCT'].includes(session.state) || !session.gate?.id) {
    return { action: 'none' };
  }
  const status = await verify(session.gate.id);
  const attempts = (session.gate.attempts ?? 0) + 1;
  const fallbacks = (session.gate.fallbacks ?? []).length;
  const action = classifyAnswer(status, attempts, fallbacks);
  appendRunLog({ mode: 'gate-answer', gate: session.gate.id, status: `exit-${status}`, attempt: attempts });
  if (action === 'resume') return { ...session, state: 'RESUME', lastVerify: 0, action: 'resume' };
  if (action === 'fallback') return { ...session, state: 'REINSTRUCT', gate: { ...session.gate, attempts }, action: 'fallback' };
  if (action === 'block') return { action: 'block', gate: session.gate.id, reason: 'GATE_DENIED' };
  return { ...session, state: 'REINSTRUCT', lastVerify: status, gate: { ...session.gate, attempts }, action: 'reinstruct' };
}
