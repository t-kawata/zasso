// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// Append-only lessons store. A lesson is a reusable observation, not a gate.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname } from 'node:path';

/** Append one lesson as a JSON line. */
export function appendLesson(target, lesson) {
  if (typeof lesson?.topic !== 'string' || lesson.topic.trim().length === 0) {
    throw new Error('lesson requires a non-empty topic');
  }
  if (typeof lesson?.lesson !== 'string' || lesson.lesson.trim().length === 0) {
    throw new Error('lesson requires a non-empty lesson');
  }
  mkdirSync(dirname(target), { recursive: true });
  appendFileSync(target, `${JSON.stringify({ topic: lesson.topic, lesson: lesson.lesson })}\n`, 'utf8');
  return lesson;
}

/** Read all lessons in file order. */
export function readLessons(target) {
  if (!existsSync(target)) return [];
  const text = readFileSync(target, 'utf8').trim();
  if (text.length === 0) return [];
  return text.split('\n').map((line) => JSON.parse(line));
}
