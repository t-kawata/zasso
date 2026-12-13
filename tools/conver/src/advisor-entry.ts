// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// [::TICKET::] PX-508 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-508 --for-spec --no-implementation-order`.
// advisor-entry.ts — standalone entry point for the read-only project adviser.
//
// The bundle is emitted beside conver.js so any harness can run the same tool
// without depending on Claude Code hooks or a Python runtime.
import { main } from "./advisor/cli.js";

const exitCode = main(process.argv.slice(2));
process.exitCode = exitCode;
