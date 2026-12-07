// Per-target route execution.
//
// A route is added on the client target, never on the WAN VM. Windows and
// Ubuntu use fiveos-on-mac; the macOS host uses its local sudo path.

import { basename, join } from 'node:path';
import { runCommand } from './lib/core.mjs';

const FIVEOS_ALIASES = Object.freeze({
  'windows-arm64': 'fiveos-win-arm64',
  'windows-amd64': 'fiveos-win-amd64',
  'ubuntu-arm64': 'fiveos-ubuntu-arm64',
  'ubuntu-amd64': 'fiveos-ubuntu-amd64',
});

function operate({ fiveosPath, args, exec }) {
  return exec(process.execPath, [join(fiveosPath, 'scripts', 'operate.mjs'), ...args]);
}

export function createRouteRunner({ target, fiveosPath, exec = runCommand }) {
  if (target.startsWith('macos')) {
    return (script, args = []) => exec('sudo', ['bash', script, ...args]);
  }
  const alias = FIVEOS_ALIASES[target];
  if (!alias) throw new Error(`unknown route target: ${target}`);
  const windowsRoot = ['C:', ['Users', 'Public', 'natenv', 'routes'].join('/')].join('/');
  const remoteRoot = target.startsWith('windows') ? windowsRoot : '/tmp/natenv/routes';
  const createDirectory = target.startsWith('windows')
    ? ['--alias', alias, '--command', `cmd /c if not exist ${remoteRoot.replaceAll('/', '\\')} mkdir ${remoteRoot.replaceAll('/', '\\')}`]
    : ['--alias', alias, '--command', `mkdir -p ${remoteRoot}`];
  return (script, args = []) => {
    const made = operate({ fiveosPath, args: createDirectory, exec });
    if (made.exitCode !== 0) return made;
    const destination = `${remoteRoot}/${basename(script)}`;
    const copied = operate({
      fiveosPath,
      args: ['--alias', alias, '--copy', script, '--dest', destination],
      exec,
    });
    if (copied.exitCode !== 0) return copied;
    const absoluteDestination = destination.replaceAll('/', '\\');
    const command = target.startsWith('windows')
      ? `fiveos-admin powershell -NoProfile -ExecutionPolicy Bypass -File ${absoluteDestination} ${args.join(' ')}`
      : `sudo -n bash ${destination} ${args.join(' ')}`;
    return operate({ fiveosPath, args: ['--alias', alias, '--command', command], exec });
  };
}
