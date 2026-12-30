/** Read plain rows without treating user fields as layout record metadata. */
export function layoutRows(input: unknown): Record<string, unknown>[] {
  const rows = input && typeof input === 'object' && 'rows' in input ? input.rows : input
  if (!Array.isArray(rows) || !rows.length || rows.some(row => !row || typeof row !== 'object' || Array.isArray(row))) {
    throw new Error('Expected an array of records or a data source with rows')
  }
  return rows
}
