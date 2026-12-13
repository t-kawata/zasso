// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// scope-request-cli.ts — the agent-facing declaration of a cross-package write.
//
// The CLI writes a request under .conver/grants. The permission handler validates
// it mechanically and records the grant; the request is not a security token.
import path from "node:path";

import { writeGrantRequest } from "./grant.js";
import type { GrantRequest } from "./grant.js";
import { createCommandScope } from "./scope.js";
import { AdvisorError } from "./types.js";

export { writeGrantRequest } from "./grant.js";

/** Parse the CLI grammar into one request. */
export function parseScopeRequestArgs(argv: readonly string[]): GrantRequest {
  const flags = new Map<string, string>();
  const files: string[] = [];
  const evidence: string[] = [];
  let alreadyChanged = false;
  for (const argument of argv) {
    if (argument === "--already-changed") {
      alreadyChanged = true;
      continue;
    }
    const separator = argument.indexOf("=");
    if (separator < 0) {
      throw new AdvisorError("INVALID_ARGUMENT", `argument must be --name=value: ${argument}`);
    }
    const name = argument.slice(0, separator);
    const value = argument.slice(separator + 1);
    if (name === "--files") {
      files.push(value);
    } else if (name === "--evidence") {
      evidence.push(value);
    } else {
      flags.set(name, value);
    }
  }
  const to = flags.get("--to");
  const reason = flags.get("--reason");
  if (to === undefined || to.trim() === "") {
    throw new AdvisorError("INVALID_REQUEST", "--to is required");
  }
  if (reason === undefined || reason.trim() === "") {
    throw new AdvisorError("INVALID_REQUEST", "--reason is required");
  }
  if (files.length === 0) {
    throw new AdvisorError("INVALID_REQUEST", "at least one --files is required");
  }
  return {
    to,
    files: files.map((file) => path.resolve(file)),
    reason,
    evidence,
    ...(alreadyChanged ? { alreadyChanged: true } : {}),
  };
}

/** Run the CLI; write the request and print its path. */
export function main(
  argv: readonly string[],
  options: {
    readonly root?: string;
    readonly out?: (text: string) => void;
    readonly err?: (text: string) => void;
  } = {},
): number {
  const out = options.out ?? ((text: string) => process.stdout.write(text));
  const err = options.err ?? ((text: string) => process.stderr.write(text));
  try {
    const request = parseScopeRequestArgs(argv);
    const root = options.root ?? createCommandScope(process.cwd()).workspaceRoot ?? process.cwd();
    const file = writeGrantRequest(root, request);
    out(`scope request recorded: ${file}\n`);
    return 0;
  } catch (error) {
    if (error instanceof AdvisorError) {
      err(`[scope-request] ${error.code}: ${error.message}\n`);
      return 1;
    }
    err(`[scope-request] INTERNAL: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
