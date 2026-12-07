// Coarse mode dispatch for the natenv control skill.
//
// Arguments select a mode only. Task detail belongs after the first newline.

export const MODES = Object.freeze([
  'status',
  'up',
  'down',
  'test',
  'operate',
  'build',
  'qualify',
  'install',
  'verify',
  'diagnose',
]);

export function parseInvocation(raw) {
  const [firstLine = '', ...rest] = String(raw ?? '').split('\n');
  const tokens = firstLine.trim().split(/\s+/).filter(Boolean);
  const request = rest.join('\n').trim();
  if (tokens.length === 0) return { mode: 'status', request };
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
