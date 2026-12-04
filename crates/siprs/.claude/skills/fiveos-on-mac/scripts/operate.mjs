// One target operation. Caller resolves alias, admin path, and ports via OKF.

import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const skillRoot = dirname(dirname(fileURLToPath(import.meta.url)));
const assets = process.env.FIVEOS_ASSETS || join(skillRoot, 'fiveos');

function option(args, name) {
  const index = args.indexOf(name);
  return index === -1 ? null : args[index + 1];
}

const args = process.argv.slice(2);
const alias = option(args, '--alias');
const command = option(args, '--command');
const source = option(args, '--copy');
const destination = option(args, '--dest');
const admin = args.includes('--admin');

if (!alias || (!command && !source)) {
  process.stderr.write('usage: operate.mjs --alias <alias> (--command "<cmd>" | --copy <src> [--dest <dst>]) [--admin]\n');
  process.exitCode = 2;
} else if (admin && !alias.includes('win')) {
  process.stderr.write('--admin is Windows-only; use an explicit sudo -n command on Ubuntu\n');
  process.exitCode = 2;
} else {
  const remote = admin ? `fiveos-admin -- ${command}` : command;
  const result = command
    ? spawnSync('ssh', ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', alias, remote], {
      encoding: 'utf8', timeout: 600000, env: process.env,
    })
    : spawnSync('scp', ['-o', 'BatchMode=yes', source, `${alias}:${destination ?? '.'}`], {
      encoding: 'utf8', timeout: 600000, env: process.env,
    });
  process.stdout.write(`${JSON.stringify({
    schema: 'fiveos-operate/v1',
    alias,
    admin,
    action: command ? 'exec' : 'copy',
    exitCode: result.status,
    stdout: result.stdout ?? '',
    stderr: (result.stderr ?? '').slice(-4000),
  })}\n`);
  process.exitCode = result.status ?? 1;
}
