// Lab service lifecycle. Services run inside the declared WAN namespace.

export function startServices({ manifest, runCommandOnWan }) {
  return (manifest.services ?? []).map((service) => {
    if (!service.command) {
      return { exitCode: 4, stdout: '', stderr: `NOT_RUN: service ${service.id} command` };
    }
    return runCommandOnWan(['ip', 'netns', 'exec', service.namespace, ...service.command]);
  });
}

export function stopServices({ manifest, runCommandOnWan }) {
  return (manifest.services ?? []).map((service) => {
    const command = service.stop_command ?? ['pkill', '-f', service.command?.[0] ?? service.id];
    return runCommandOnWan(['ip', 'netns', 'exec', service.namespace, ...command]);
  });
}

export function probeService({ service, runCommandOnWan }) {
  const command = service.probe?.command;
  if (!command) return false;
  return runCommandOnWan(['ip', 'netns', 'exec', service.namespace, ...command]).exitCode === 0;
}
