#!/usr/bin/env node
// [::TICKET::] PX-534 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-534 --for-spec --no-implementation-order`.
/**
 * refresh-ledger-digests.js — CLI wrapper for refresh-ledger-digests.mjs.
 *
 * Usage:
 *   node refresh-ledger-digests.js --package=<dir> [--rfc=<RFC.md>] [--sidecar=<file>]
 *     [--spec=<spec.md>] [--workspace=<root>] [--write]
 */

import { main } from './refresh-ledger-digests.mjs';

process.exit(main());
