// One target operation, delegated to fiveos-on-mac.

import { join } from 'node:path';
import { SKILL_ROOT, runCommand } from './lib/core.mjs';
import { resolveFiveos } from './fiveos.mjs';

export function operateArgs({ alias, command, copy, dest, admin = false }) {
  const args = ['--alias', alias];
  if (command) args.push('--command', command);
  if (copy) args.push('--copy', copy, '--dest', dest ?? '.');
  if (admin) args.push('--admin');
  return args;
}

export function runOperate({ fiveosPath, operation, exec = runCommand }) {
  return exec(process.execPath, [join(fiveosPath, 'scripts', 'operate.mjs'), ...operateArgs(operation)]);
}

export function operateMain() {
  const args = process.argv.slice(2);
  const option = (name) => {
    const index = args.indexOf(name);
    return index === -1 ? null : args[index + 1];
  };
  const alias = option('--alias');
  const command = option('--command');
  const copy = option('--copy');
  if (!alias || (!command && !copy)) {
    process.stderr.write('usage: operate.mjs --alias NAME (--command CMD | --copy SRC [--dest DST]) [--admin]\n');
    process.exitCode = 2;
    return;
  }
  const fiveos = resolveFiveos({ skillRoot: SKILL_ROOT });
  const result = runOperate({
    fiveosPath: fiveos.path,
    operation: {
      alias,
      command,
      copy,
      dest: option('--dest'),
      admin: args.includes('--admin'),
    },
  });
  process.stdout.write(`${JSON.stringify({ schema: 'natenv-operate/v1', ...result })}\n`);
  process.exitCode = result.exitCode;
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  operateMain();
}
