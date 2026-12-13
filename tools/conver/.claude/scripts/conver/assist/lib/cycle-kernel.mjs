// [::TICKET::] PX-505 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-505 --for-spec --no-implementation-order`.
// ESM adapter over the CommonJS kernel so both module systems share one implementation.
import kernel from './cycle-kernel.cjs';

export const {
  EDGE_KIND,
  ORDERING_KINDS,
  DATA_KINDS,
  CYCLE_LIMIT,
  CUT_LIMIT,
  MAX_CUT_EDGES,
  classifyEdges,
  findCyclePaths,
  findStronglyConnectedComponents,
  rankMinimalCuts,
  topologicalOrder,
} = kernel;
