/**
 * Append-only tree editing shared by stage-one planning and derivation.
 *
 * The tree is a rendered directory tree. A new package path may add missing
 * intermediate directories, but an existing node is never renamed or removed.
 */

// [::TICKET::] PX-463 changes.
export function appendTreeChild(tree, addition) {
  const segments = String(addition.path).split('/');
  const root = (tree ?? []).find((node) => node.path === segments[0]);
  if (!root) throw new Error(`TREE_PARENT_NOT_FOUND: ${segments[0]}`);
  let cursor = root;
  for (const segment of segments.slice(1)) {
    const path = `${cursor.path}/${segment}`;
    let child = (cursor.children ?? []).find((entry) => entry.name === segment);
    if (!child) {
      child = { name: segment, path, kind: 'dir', children: [] };
      cursor.children = [...(cursor.children ?? []), child];
    }
    cursor = child;
  }
}
