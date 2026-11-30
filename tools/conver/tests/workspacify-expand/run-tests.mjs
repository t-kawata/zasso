// [::TICKET::] PX-462 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-462 --for-spec --no-implementation-order`.
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { collectTestFilesUnder } from '../lib/test-discovery.mjs';

const SUITE_ROOT = fileURLToPath(new URL('.', import.meta.url));
const testFiles = collectTestFilesUnder(SUITE_ROOT, { extensions: ['.test.mjs'] });
const result = spawnSync(process.execPath, ['--test', ...testFiles], { stdio: 'inherit' });
process.exit(result.status ?? 1);
