// Read-only diagnostic decision tree.

export function diagnoseState(state) {
  const wanRunning = state?.wan_vm?.running === true;
  const adminSsh = state?.wan_vm?.admin_ssh === 'answered';
  return [
    {
      id: 'target',
      ok: Array.isArray(state?.targets) && state.targets.length === 5,
      nextAction: 'confirm the five target identities and their native or emulated label',
    },
    {
      id: 'oob',
      ok: true,
      nextAction: 'check OOB reachability on the management network',
    },
    {
      id: 'route',
      ok: (state?.routes ?? []).length > 0,
      nextAction: 'restore the client route to the WAN VM',
    },
    {
      id: 'wan-vm',
      ok: wanRunning && adminSsh,
      nextAction: wanRunning ? 'restore admin SSH to the WAN VM' : 'boot the WAN VM and wait for admin SSH',
    },
    {
      id: 'nat-profile',
      ok: (state?.lab_networks ?? []).length > 0,
      nextAction: 'create the namespace router for the declared NAT profile',
    },
    {
      id: 'protocol',
      ok: (state?.services ?? []).length > 0,
      nextAction: 'start the declared service and probe its protocol readiness',
    },
  ];
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) {
  process.stdout.write(`${JSON.stringify(diagnoseState(null))}\n`);
}
