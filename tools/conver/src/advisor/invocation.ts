// invocation.ts — canonical command prefix for reproducible advisor instructions.
//
// The CLI replaces this prefix with the script path it was actually invoked
// through when that path is known. Library callers keep the root-anchored
// installed entrypoint so tests and generated reports still name a real file.
export const DEFAULT_ADVISOR_COMMAND =
  'node "$(git rev-parse --show-toplevel)/.claude/scripts/conver/advisor.js"';
