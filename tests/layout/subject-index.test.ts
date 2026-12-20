import { describe, expect, it } from 'vitest'
import { buildSubjectIndex, layoutGrid, type IndexMarker } from '../../src/index.js'

describe('Subject index', () => {
  it('groups paths by label and sorts readings without collapsing equal keys', () => {
    const markers: IndexMarker[] = [
      { path: ['A', { label: 'A-2', sortKey: 'A2' }], reference: 4 },
      { path: ['A', 'A2'], reference: 1 },
      { path: ['A', 'A-2'], reference: 3 },
      { path: ['A', { label: 'A-10', sortKey: 'A10' }], reference: 2 },
      { path: ['A'], reference: 5 },
      { path: ['B', 'A2'], reference: 9 },
    ]
    const index = buildSubjectIndex(markers)
    expect(index).toEqual(buildSubjectIndex(markers.slice().reverse()))
    expect(index.map(e => e.label)).toEqual(['A', 'B'])
    expect(index[0]!.children.map(e => e.label)).toEqual(['A-10', 'A-2', 'A2'])
    expect(index[0]!.children[1]!.pages).toEqual([{ start: 3, end: 3 }, { start: 4, end: 4 }])
    expect(index[0]!.pages).toEqual([{ start: 5, end: 5 }])
    expect(index[1]!.children[0]!.pages).toEqual([{ start: 9, end: 9 }])
  })

  it('merges overlaps and duplicates without changing caller-owned intervals', () => {
    const range = Object.freeze({ start: 2, end: 5 })
    const markers: IndexMarker[] = [8, range, 3, { start: 5, end: 7 }, 3, 12, 12]
      .map(reference => ({ path: ['Entry'], reference }))
    expect(buildSubjectIndex(markers)[0]!.pages).toEqual([
      { start: 2, end: 7 }, { start: 8, end: 8 }, { start: 12, end: 12 },
    ])
    expect(buildSubjectIndex(markers, { mergeConsecutive: true })[0]!.pages)
      .toEqual([{ start: 2, end: 8 }, { start: 12, end: 12 }])
    expect(range.end).toBe(5)
  })

  it('orders nested terms and deduplicates cross-references in a one-shot iterable', () => {
    const path = ['Topics', 'People', 'Names']
    const entries: IndexMarker[] = [
      { path, reference: { see: 'Other' } }, { path, reference: { see: 'Other' } },
      { path, reference: { seeAlso: 'Related' } }, { path, reference: { seeAlso: 'Similar' } },
    ]
    const tree = buildSubjectIndex(entries.values(), { compare: (a, b) => a < b ? 1 : a > b ? -1 : 0 })
    expect(tree[0]!.children[0]!.children[0]).toEqual({
      label: 'Names', pages: [], children: [], see: ['Other'], seeAlso: ['Similar', 'Related'],
    })
  })

  it('regenerates references from the actual positions after inserting a record', () => {
    function index(rows: string[]) {
      const pages = layoutGrid(rows, { master: { width: 100, height: 100, rows: 2, columns: 2 }, startPageNumber: 8 })
      return buildSubjectIndex(pages.flatMap(p => p.items.map(c => ({ path: [c.record], reference: p.number }))))
    }
    const original = ['A', 'B', 'A', 'C', 'A']
    expect(index(original)[2]!.pages).toEqual([{ start: 8, end: 8 }])
    expect(index(['B', ...original])[2]!.pages).toEqual([{ start: 9, end: 9 }])
    expect(index(original)[0]!.pages).toEqual([{ start: 8, end: 8 }, { start: 9, end: 9 }])
  })

  it('rejects invalid topics, conflicting readings, and invalid page references', () => {
    expect(buildSubjectIndex([])).toEqual([])
    expect(() => buildSubjectIndex([{ path: [], reference: 1 }])).toThrow(/path/)
    expect(() => buildSubjectIndex([{ path: [''], reference: 1 }])).toThrow(/label/)
    expect(() => buildSubjectIndex(['Z', 'X'].map(sortKey => ({ path: [{ label: 'A', sortKey }], reference: 1 }))))
      .toThrow(/sort keys/)
    for (const reference of [0, -1, 1.5, NaN, Infinity, { start: 2, end: 1 }, { see: '' }, { seeAlso: '' }]) {
      expect(() => buildSubjectIndex([{ path: ['A'], reference }])).toThrow()
    }
  })
})
