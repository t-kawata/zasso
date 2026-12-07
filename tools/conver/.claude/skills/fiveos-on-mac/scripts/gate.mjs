// Human Gate Protocol state machine and gate card renderer.
//
// A human completion message is a trigger, never evidence. Only a zero return
// from the verification predicate advances the session. Exit class 5 is an
// infrastructure repair and never consumes a human attempt.
//

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));

export const GATE_STATES = Object.freeze(['AUTO', 'GATE_CARD', 'VERIFY', 'REINSTRUCT', 'RESUME', 'REPAIR', 'BLOCKED']);

export const GATE_EXIT_CLASSES = Object.freeze({
  0: 'pass',
  2: 'denied',
  3: 'pending',
  4: 'unknown',
  5: 'infrastructure',
});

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

/** Translate a verification exit code into its contract class. */
export function classifyGateExit(code) {
  return GATE_EXIT_CLASSES[code] ?? 'error';
}

function formatMinutes(seconds) {
  const value = Math.max(1, Math.round(Number(seconds) / 60));
  return `${value} minute${value === 1 ? '' : 's'}`;
}

function renderActions(actions = []) {
  return actions.map((action, index) => {
    const lines = [`${index + 1}. ${action.en}`];
    if (action.command) lines.push(`   \`${action.command}\``);
    if (action.expected) lines.push(`   Expected: ${action.expected}`);
    return lines.join('\n');
  }).join('\n');
}

let cachedJapaneseCatalog = null;

/** Load the embedded Japanese catalog. A missing file is a localization defect. */
export function loadJapaneseCatalog() {
  if (cachedJapaneseCatalog) return cachedJapaneseCatalog;
  cachedJapaneseCatalog = JSON.parse(readFileSync(join(skillRoot, 'fiveos/gates.ja.json'), 'utf8'));
  return cachedJapaneseCatalog;
}

function japaneseEntry(catalog, id) {
  const entry = catalog.gates?.[id];
  if (!entry) throw new Error(`LOCALE_MISSING: ${id}`);
  return entry;
}

function renderJapaneseActions(actions, gate, catalog) {
  return actions.map((action, index) => {
    const lines = [`${index + 1}. ${action.text}`];
    const command = gate.actions?.[index]?.command;
    if (command) lines.push(`   \`${command}\``);
    if (action.expected) lines.push(`   ${catalog.card.expected_prefix}: ${action.expected}`);
    return lines.join('\n');
  }).join('\n');
}

/**
 * Render the first instruction card. It contains every field the human needs.
 * The English shape is the backward-compatible default; runtime callers select
 * Japanese through FIVEOS_LANG.
 *
 * @param {{gate: object, locale?: string, catalog?: object}} input
 * @returns {string}
 */
export function renderGateCard({ gate, locale = 'en', catalog }) {
  if (locale === 'ja') {
    const book = catalog ?? loadJapaneseCatalog();
    const entry = japaneseEntry(book, gate.id);
    const fallbacks = (gate.fallbacks ?? []).length > 0
      ? `\n${book.card.fallback}\n${book.card.fallback_body.replace('{fallbacks}', gate.fallbacks.join(', '))}\n`
      : '';
    const safety = (entry.safety ?? []).length > 0
      ? `\n${book.card.safety}\n${entry.safety.map((item) => `- ${item}`).join('\n')}\n`
      : '';
    return [
      book.card.heading.replace('{id}', gate.id).replace('{title}', entry.title),
      '',
      book.card.why,
      entry.why,
      '',
      book.card.do,
      renderJapaneseActions(entry.actions, gate, book),
      '',
      book.card.check,
      book.card.check_body.replace('{verify}', gate.verify.name),
      '',
      `${book.card.time} ${book.card.time_body.replace('{minutes}', String(formatMinutes(gate.timeout_seconds)))}`,
      safety,
      fallbacks,
      book.card.done,
      book.card.done_body,
      '',
    ].join('\n');
  }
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
 * @param {{gate: object, attempt: number, evidence: string, cause: string, action: string, locale?: string, catalog?: object}} input
 * @returns {string}
 */
export function renderReinstruction(context) {
  const { gate, attempt, evidence, cause, action, locale = 'en', catalog } = context;
  if (locale === 'ja') {
    const book = catalog ?? loadJapaneseCatalog();
    const entry = japaneseEntry(book, gate.id);
    const fallbacks = (gate.fallbacks ?? []).length > 0
      ? `\n${book.reinstruct.fallback}\n${gate.fallbacks.join(', ')}\n`
      : '';
    return [
      book.reinstruct.heading.replace('{id}', gate.id).replace('{attempt}', String(attempt)),
      '',
      book.reinstruct.checked,
      evidence,
      '',
      book.reinstruct.cause,
      cause,
      '',
      book.reinstruct.next,
      action,
      '',
      book.reinstruct.recheck,
      book.reinstruct.recheck_body.replace('{verify}', gate.verify.name),
      fallbacks,
      book.reinstruct.done,
      book.reinstruct.done_body,
      '',
    ].join('\n');
  }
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
  if (classifyGateExit(status) === 'infrastructure') {
    // Infrastructure failures are repaired, never charged to the human.
    return { ...session, state: 'REPAIR', lastVerify: status };
  }
  return {
    ...session,
    state: 'REINSTRUCT',
    lastVerify: status,
    gate: { ...session.gate, attempts: (session.gate.attempts ?? 0) + 1 },
  };
}

export function formatVerificationStatus(code, locale = 'en') {
  const japanese = {
    0: '合格',
    2: '拒否',
    3: '保留',
    4: '不明',
    5: '環境エラー',
  };
  if (locale === 'ja') return japanese[code] ?? 'エラー';
  const english = {
    0: 'passed',
    2: 'denied',
    3: 'pending',
    4: 'unknown',
    5: 'infrastructure',
  };
  return english[code] ?? 'error';
}
