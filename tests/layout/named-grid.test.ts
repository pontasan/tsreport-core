import { describe, expect, it } from 'vitest'
import { layoutGrid, renderGrid, type GridItem, type GridMaster } from '../../src/index.js'

const master: GridMaster = { width: 120, height: 100, columns: 3, rows: 2 }
const small: GridMaster = { ...master, columns: 2, rows: 1 }
const namedMasters = { detail: small, summary: small }
const detail = { masterName: 'detail' }
const summary = { masterName: 'summary' }
const item = (record: GridItem) => record

for (const pagination of ['auto', 'compact'] as const) {
  describe('Named masters in ' + pagination + ' pagination', () => {
    const config = { master, namedMasters, item, pagination }

    it('changes designs without filling a previous hole or carrying an unrelated heading', () => {
      const pages = layoutGrid([
        { repeatHeader: true }, {}, detail, detail, detail, summary, {}, {},
      ], config)
      expect(pages.map(p => p.masterName)).toEqual([undefined, 'detail', 'detail', 'summary', undefined])
      expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0, 1], [2, 3], [4], [5], [6, 7]])
      expect(pages[2]!.items[0]!.repeated).toBeUndefined()
      expect(pages[4]!.master).toBe(master)
      const used: string[] = []
      renderGrid(pages, {
        content: (_, page) => {
          if (page.masterName) used.push(page.masterName)
          return []
        },
      })
      expect(used).toEqual(['detail', 'detail', 'detail', 'summary'])
    })

    it('uses the incoming design on a blank and repeats only within the same design', () => {
      const pages = layoutGrid([
        { ...detail, repeatHeader: true, keepWithNext: 'track', breakBefore: 'right' },
        detail, detail, { ...summary, breakBefore: 'left' }, {},
      ], { ...config, binding: 'right', first: master, right: master, left: master })
      expect(pages.map(p => [p.side, p.masterName, p.items.map(i => i.index)])).toEqual([
        ['left', 'detail', []], ['right', 'detail', [0, 1]], ['left', 'detail', [0, 2]],
        ['right', 'summary', []], ['left', 'summary', [3]], ['right', undefined, [4]],
      ])
      expect(pages[2]!.items[0]!.repeated).toBe(true)
      expect(pages.every((p, i) => p.master === (i === 5 ? master : small))).toBe(true)
    })

    it('uses one design per physical side and recomputes it after an edit', () => {
      const settings = { ...config, startPageNumber: 18, namedMasters: {
        detail: (n: number, side: string) => ({ ...small, height: n, columns: side === 'left' ? 1 : 3 }),
      } }
      const a = layoutGrid([detail, detail, detail], settings)
      const b = layoutGrid([{}, detail, detail, detail], settings)
      expect(a.map(p => [p.master.height, p.items.length])).toEqual([[18, 1], [19, 2]])
      expect(b.map(p => [p.master.height, p.items.length])).toEqual([[100, 1], [19, 3]])
    })

    it('requires an explicit definition and rejects incompatible keeps', () => {
      for (const name of ['', 'DETAIL', '__proto__', 'constructor']) {
        expect(() => layoutGrid([{ masterName: name }], config)).toThrow(/master/)
      }
      expect(() => layoutGrid([detail], { ...config, namedMasters: {} })).toThrow(/master/)
      expect(() => layoutGrid([{ ...detail, keepWithNext: 'page' }, {}], config)).toThrow(/keep/)
      expect(() => layoutGrid([{ keepWithNext: 'track' }, detail], config)).toThrow(/keep/)
      expect(() => layoutGrid([detail], { ...config, namedMasters: {
        detail: () => { throw Error('selector failed') },
      } })).toThrow(/selector failed/)
    })
  })
}

it('plans competing page starts with distinct master names at the same depth', () => {
  const calls = new Set<string>()
  const pages = layoutGrid([{}, {}, {}, detail, detail, detail], {
    master: { ...small, columns: 3 }, item, pagination: 'compact',
    namedMasters: { detail: n => ({ ...small, columns: n === 2 ? 1 : 3 }) },
    pagePenalty(page) {
      calls.add(page.number + '/' + (page.masterName ?? 'default'))
      return page.number === 2 && page.masterName === 'detail' ? 1 : 0
    },
  })
  expect(calls.has('2/default')).toBe(true)
  expect(calls.has('2/detail')).toBe(true)
  expect(pages.map(p => p.items.map(i => i.index))).toEqual([[0, 1], [2], [3, 4, 5]])
})

for (const pagination of ['auto', 'compact'] as const) {
  describe('Named opening in ' + pagination + ' pagination', () => {
    const config = {
      master, pagination, item, namedMasters: {
        detail: (_: number, side: 'left' | 'right', opening: boolean) =>
          opening ? { ...small, reserved: [{ row: 0, column: side === 'left' ? 0 : 1 }] } : small,
        summary: small,
      },
    }

    it('opens again after a master switch and reclaims reserved cells on overflow', () => {
      const pages = layoutGrid([detail, detail, detail, summary, detail, detail, detail], config)
      expect(pages.map(p => p.items.map(t => [t.index, t.column]))).toEqual([
        [[0,0]], [[1,0],[2,1]], [[3,0]], [[4,1]], [[5,0],[6,1]],
      ])
    })

    it('uses the opening on a required blank and on the requested content side', () => {
      const pages = layoutGrid([{ ...detail, breakBefore: 'left' }, detail, detail], config)
      expect(pages.map(p => p.master.reserved?.[0]?.column)).toEqual([1,0,undefined])
      expect(pages.map(p => p.items.length)).toEqual([0,1,2])
    })

    it('retains the continuation after a forced break and a repeated heading', () => {
      const pages = layoutGrid([{ ...detail, repeatHeader: true }, { ...detail, breakBefore: 'page' }, detail], config)
      expect(pages.map(p => p.items.map(t => t.index))).toEqual([[0],[0,1],[0,2]])
      expect(pages[2]!.items[0]!.repeated).toBe(true)
    })

    it('does not use a continuation to fit an oversized opening', () => {
      expect(() => layoutGrid([{ ...detail, columnSpan: 2 }, detail], config)).toThrow(/do not fit/)
    })
  })
}

it('separates cached openings from continuation candidates at the same compact depth', () => {
  const seen = new Set<boolean>()
  const pages = layoutGrid([{}, {}, detail, detail, detail], {
    pagination: 'compact', master: small, item,
    namedMasters: { detail(n, _, opening) {
      if (n === 3) seen.add(opening)
      return opening ? { ...small, columns: 1 } : small
    } },
  })
  expect(seen).toEqual(new Set([true, false]))
  expect(pages.map(p => p.items.map(t => t.index))).toEqual([[0,1],[2],[3,4]])
})
