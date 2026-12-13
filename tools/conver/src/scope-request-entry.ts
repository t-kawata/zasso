// [::TICKET::] PX-509 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-509 --for-spec --no-implementation-order`.
// scope-request-entry.ts — standalone entry point for the grant request CLI.
import { main } from "./advisor/scope-request-cli.js";

process.exitCode = main(process.argv.slice(2));
