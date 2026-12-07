// Capture lifecycle. The script writes /out/packets.pcap on the WAN VM.

import { join } from 'node:path';

function scriptPath(skillRoot) {
  return join(skillRoot, 'natenv', 'scripts', 'capture.sh');
}

export function startCapture({ runner, skillRoot }) {
  const result = runner(scriptPath(skillRoot), ['start']);
  return { ...result, remotePath: '/out/packets.pcap0' };
}

export function stopCapture({ runner, skillRoot }) {
  const result = runner(scriptPath(skillRoot), ['stop']);
  return { ...result, remotePath: '/out/packets.pcap0' };
}

export function collectCapture({ runDir, sshTarget }) {
  return {
    program: 'scp',
    args: [`${sshTarget}:/out/packets.pcap0`, join(runDir, 'pcap0.pcap')],
  };
}
