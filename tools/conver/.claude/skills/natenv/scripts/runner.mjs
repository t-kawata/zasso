// One acceptance-matrix entry. The adapter owns the product behavior.

export function runEntry({ entry, adapter }) {
  if (!adapter) return { entry: entry.id, status: 'NOT_RUN', facility: 'product adapter' };
  const result = adapter(entry) ?? { status: 'NOT_RUN' };
  return { entry: entry.id, ...result };
}
