// Product adapter lifecycle. The adapter is a control surface, not a substitute.

export function adapterCommand({ adapterPath, command, args = [] }) {
  return { program: adapterPath, args: [command, ...args] };
}

export function runAdapter({ adapterPath, command, args = [], runner }) {
  const invocation = adapterCommand({ adapterPath, command, args });
  return runner(invocation.program, invocation.args);
}
