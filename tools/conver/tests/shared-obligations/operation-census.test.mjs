// tests/shared-obligations/operation-census.test.mjs
//
// A key-only census states presence, not every column.
// [::TICKET::] PX-479 changes. Details: `node "$(git rev-parse --show-toplevel)/.claude/scripts/tickets/show-ticket-context.js" --ticket-key=PX-479 --for-spec --no-implementation-order`.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { compareOperationCensus } from "../../.claude/scripts/shared-obligations/registry.mjs";

describe("compareOperationCensus", () => {
  it("a key-only census closes the presence bijection", () => {
    const result = compareOperationCensus({
      censusRows: [{ key: "activity.open", value: "activity.open" }],
      artifact: { operations: [{ id: "activity.open", disposition: "not-active" }] },
      packages: [],
      allocateManifest: null,
    });
    assert.deepEqual(result.mismatches, []);
  });

  it("a key-only census still reports a missing artifact row", () => {
    const result = compareOperationCensus({
      censusRows: [{ key: "activity.get", value: "activity.get" }],
      artifact: { operations: [] },
      packages: [],
      allocateManifest: null,
    });
    assert.equal(result.mismatches.length, 1);
    assert.equal(result.mismatches[0].operationId, "activity.get");
    assert.equal(result.mismatches[0].field, "presence");
  });

  it("a full census row still compares a stated column", () => {
    const result = compareOperationCensus({
      censusRows: [
        {
          operation_id: "activity.open",
          kind: "capability",
          disposition: "not-active",
          purpose: "create",
        },
      ],
      artifact: {
        operations: [
          { id: "activity.open", kind: "capability", disposition: "not-active", purpose: "read" },
        ],
      },
      packages: [],
      allocateManifest: null,
    });
    assert.equal(result.mismatches.length, 1);
    assert.equal(result.mismatches[0].field, "purpose");
    assert.equal(result.mismatches[0].expected, "create");
    assert.equal(result.mismatches[0].actual, "read");
  });
});
