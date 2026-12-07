// WAN VM lifecycle.
//
// The WAN VM is owned here; target provisioning remains fiveos-on-mac's job.
// A missing media, license, or account is a portal gate, never a download.

import { join, relative } from 'node:path';
import { runCommand } from './lib/core.mjs';

const VMRUN = '/Applications/VMware Fusion.app/Contents/Library/vmrun';
const SSH_OPTIONS = ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=15'];

function shellQuote(value) {
  return `'${String(value).replaceAll("'", "'\\''")}'`;
}

function remoteCommand(parts) {
  return parts.map(shellQuote).join(' ');
}

export function wanVmStatus(state) {
  return {
    running: state?.wan_vm?.running === true,
    adminSsh: state?.wan_vm?.admin_ssh ?? 'unknown',
  };
}

export function provisionWanVm({ media }) {
  if (!media) return { action: 'gate', gate: { id: 'wan-vm-media', class: 'portal' } };
  return { action: 'continue', phase: 'wan-vm' };
}

export function remoteRunner({ target = null, address = null, remoteRoot = null, skillRoot = null, exec = runCommand }) {
  const host = target ?? address;
  return (script, args = []) => {
    const remoteScript = remoteRoot && skillRoot
      ? join(remoteRoot, relative(join(skillRoot, 'natenv'), script))
      : script;
    return exec('ssh', [...SSH_OPTIONS, host, remoteCommand(['sudo', 'bash', remoteScript, ...args])]);
  };
}

export function wanCommandRunner({ target, exec = runCommand }) {
  return (args = []) => exec('ssh', [...SSH_OPTIONS, target, remoteCommand(['sudo', ...args])]);
}

export function probeWanVm({ target, exec = runCommand }) {
  const result = exec('ssh', [...SSH_OPTIONS, target, 'true']);
  return {
    running: result.exitCode === 0,
    adminSsh: result.exitCode === 0 ? 'answered' : 'unreachable',
  };
}

export function vmRunning({ vmxPath, exec = runCommand }) {
  const result = exec(VMRUN, ['-T', 'fusion', 'list']);
  return result.exitCode === 0 && result.stdout.includes(vmxPath);
}

export function startWanVm({ vmxPath, exec = runCommand }) {
  return exec(VMRUN, ['-T', 'fusion', 'start', vmxPath]);
}

export function bootstrapCommand({ address, skillRoot }) {
  return {
    program: 'ssh',
    args: [
      ...SSH_OPTIONS,
      address,
      'sudo',
      'bash',
      '-s',
      join(skillRoot, 'natenv', 'wan-vm', 'bootstrap.sh'),
    ],
  };
}
