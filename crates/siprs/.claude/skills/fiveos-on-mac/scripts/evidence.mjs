// Blocker evidence hygiene.
//
// A progress bar is not evidence. Keep the last lines, prefer error lines, and
// never let a raw multi-kilobyte blob reach a card or a log.
//

const PROGRESS_LINE = /%|Transfer|Dload|Upload/;
const IMPORTANT_LINE = /ERROR|WARN|FAIL/i;

/**
 * @param {string} text
 * @param {{maxLines?: number, importantLimit?: number}} [limits]
 * @returns {string}
 */
export function filterEvidence(text, { maxLines = 40, importantLimit = 10 } = {}) {
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  const clean = lines.filter((line) => line.length > 0 && !PROGRESS_LINE.test(line));
  const important = clean.filter((line) => IMPORTANT_LINE.test(line)).slice(-importantLimit);
  const tail = clean.slice(-maxLines);
  return [...new Set([...important, ...tail])].join('\n');
}
