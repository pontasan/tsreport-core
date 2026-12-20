import { describe, expect, it } from 'vitest'
import { layoutTableBands, type TableBandOptions } from '../../src/layout/table-bands.js'
import { layoutFrames, renderFrames } from '../../src/layout/frames.js'

describe('atomic table bands', () => {
  it('fits partially overlapping spans without introducing a cut inside either column', () => {
    const calls: number[][] = []
    const bands = layoutTableBands([0, 1, 2, 3], {
      rowHeight: value => value + 1,
      columns: [
        { width: 8, merge: (_, b) => b === 1, measureHeight(a, w, i, n) {
          calls.push([a, w, i, n])
          return n === 2 ? 12 : 1
        } },
        { width: 4, merge: (_, b) => b === 2, measureHeight: (_, __, ___, n) => n === 2 ? 16 : 2 },
      ],
    })
    expect(calls).toEqual([[0, 8, 0, 2], [2, 8, 2, 1], [3, 8, 3, 1]])
    expect(bands.map(b => [b.start, b.end, b.width, b.height, b.edges])).toEqual([
      [0, 3, 12, 18, [0, 2, 12, 18]], [3, 4, 12, 4, [0, 4]],
    ])
    expect(bands[0]!.cells.map(c => [c.index, c.column, c.rowSpan, c.x, c.y, c.width, c.height])).toEqual([
      [0, 0, 2, 0, 0, 8, 12], [0, 1, 1, 8, 0, 4, 2],
      [1, 1, 2, 8, 2, 4, 16], [2, 0, 1, 0, 12, 8, 6],
    ])
    expect(bands[1]!.cells[0]).toMatchObject({ index: 3, record: 3, y: 0 })
  })

  it('measures one rectangle across unequal columns and multiple rows in both directions', () => {
    for (const direction of ['ltr', 'rtl'] as const) {
      const seen: number[][] = []
      const bands = layoutTableBands([2, 2, 1], {
        direction, rowHeight: 2,
        columns: [
          { width: 3, columnSpan: (n, i) => { seen.push([i]); return n }, merge: (a,b) => a === b,
            measureHeight: (_, width, i, span) => { seen.push([i,width,span]); return width } },
          { width: 4, columnSpan: (_, i) => { expect(i).toBe(2); return 2 } },
          { width: 5 },
        ],
      })
      expect(seen).toEqual([[0], [0,7,2], [2], [2,3,1]])
      expect(bands[0]!.edges).toEqual([0,2,7])
      expect(bands[0]!.cells.map(c => [c.column,c.columnSpan,c.rowSpan,c.width])).toEqual([[0,2,2,7],[2,1,1,5],[2,1,1,5]])
      expect(bands[1]!.cells.map(c => c.x)).toEqual(direction === 'rtl' ? [9,0] : [0,3])
      expect(bands[0]!.cells[0]!.x).toBe(direction === 'rtl' ? 5 : 0)
    }
  })

  it('shares a pitch across overlapping spans, honors local minima and restarts at a legal cut', () => {
    const rows = [1, 2, 3, 4, 2]
    const options: TableBandOptions<number> = {
      rowSizing: 'uniform', rowHeight: h => h,
      columns: [
        { width: 10, merge: (_, __, i) => i < 3, measureHeight: (_, __, i) => i === 0 ? 21 : 0 },
        { width: 6, merge: (_, __, i) => i === 2 || i === 3,
          measureHeight: (_, __, i) => i === 1 ? 24 : 0 },
      ],
    }
    const [first, second] = layoutTableBands(rows, options)
    expect(first!.edges).toEqual([0, 8, 16, 24, 32])
    expect(second!.edges).toEqual([0, 2])
    expect(first!.cells.map(c => [c.y,c.height])).toEqual([[0,24],[0,8],[8,24],[24,8]])
    expect(layoutTableBands([1, 2, 12, 1], options)[0]!.edges).toEqual([0,12,24,36,48])
  })

  it('uses the merged width once, preserves fractions and changes frame assignment', () => {
    const rows = [0,1,2,3]
    const seen: number[][] = []
    const options: TableBandOptions<number> = {
      rowHeight: n => n === 0 ? 4 : n === 1 ? 5 : 1,
      columns: [
        {width: 5, columnSpan: () => 2, merge: (_,__,i) => i > 1,
          measureHeight: (_,w,i,h) => { seen.push([w,i,h]); return i === 0 ? 0 : 10 } },
        {width: 3},
      ],
    }
    const uniform = layoutTableBands(rows, { ...options, rowSizing:'uniform' })
    expect(seen).toEqual([[8,0,1],[8,1,3]])
    expect(uniform[1]!.height).toBe(15)
    const frameCount = (bands: typeof uniform) => layoutFrames(bands, {
      master: { width: 8, height: 16, frames: [{ x:0, y:0, width:8, height:16 }] },
      measureHeight: b => b.height,
    }).length
    expect(frameCount(uniform)).toBe(2)
    expect(frameCount(layoutTableBands(rows, options))).toBe(1)
    const thirds = layoutTableBands(rows, { ...options, rowHeight: 0, rowSizing: 'uniform' })
    expect(thirds[1]!.edges).toEqual([0,10/3,20/3,10])
    const huge = Number.MAX_VALUE
    expect(() => layoutTableBands([huge,0], { rowHeight:n=>n, rowSizing:'uniform',
      columns:[{width:1,merge:()=>true}] })).toThrow(/depth/)
  })

  it('rejects overrun, invalid counts and intersections with a continuing cell', () => {
    for (const count of [0,-1,1.5,NaN,Infinity,3]) {
      expect(() => layoutTableBands([0], { rowHeight: 1,
        columns: [{width: 1, columnSpan: () => count}, {width: 2}] })).toThrow(/column span/)
    }
    expect(() => layoutTableBands([1,2], { rowHeight: 1,
      columns: [{width: 1, columnSpan: n => n}, {width: 1, merge: () => true}] })).toThrow(/Overlapping/)
  })

  it('checks every pair of merge masks against all possible cuts and a brute force height search', () => {
    const rows = [0, 1, 2, 3]
    for (let mask = 0; mask < 64; mask++) {
      const set = (j: number, i: number) => Boolean(mask & (1 << (3 * j + i)))
      const required = (j: number, i: number, n: number) => 1 + (i + 2 * j + n) % 4
      const bands = layoutTableBands(rows, {
        rowHeight: 1, direction: 'rtl',
        columns: [2, 3].map((width, j) => ({
          width, merge: (_, __, i) => set(j, i - 1),
          measureHeight: (_, __, i, n) => required(j, i, n),
        })),
      })
      expect(bands.map(b => b.end)).toEqual(rows.filter(i => i === 3 || !(set(0, i) || set(1, i))).map(i => i + 1))
      const bounds: number[][] = []
      for (let j = 0; j < 2; j++) {
        let start = 0
        for (const i of rows) {
          if (i !== 3 && set(j, i)) continue
          const n = i + 1 - start
          const cell = bands.flatMap(b => b.cells).find(c => c.column === j && c.index === start)!
          expect([cell.x, cell.rowSpan]).toEqual([j ? 0 : 3, n])
          expect(cell.height).toBeGreaterThanOrEqual(required(j, start, n))
          bounds.push([start, i + 1, required(j, start, n)])
          start = i + 1
        }
      }
      let best = Infinity
      for (let combination = 0; combination < 256; combination++) {
        const edges = [0]
        for (const row of rows) edges.push(edges[row]! + 1 + ((combination >> (row * 2)) & 3))
        if (bounds.every(([a, b, h]) => edges[b!]! - edges[a!]! >= h!)) best = Math.min(best, edges[4]!)
      }
      expect(bands.reduce((total, b) => total + b.height, 0)).toBe(best)
    }
  })

  it('recomputes complete rows and moves a group to the next page after a record insertion', () => {
    const config: TableBandOptions<string> = {
      columns: [{ width: 13, merge: (a, b) => a === b }, { width: 17 }], rowHeight: 4,
    }
    function flow(rows: string[]) {
      const bands = layoutTableBands(rows, config)
      return layoutFrames(bands, {
        master: { width: 40, height: 20, frames: [{ x: 5, y: 4, width: 30, height: 12 }] },
        measureHeight: band => band.height,
      })
    }
    expect(flow(['a','b','b'])).toHaveLength(1)
    const pages = flow(['a','a','b','b'])
    expect(pages.map(p => p.items.map(t => t.record.start))).toEqual([[0], [2]])
    const doc = renderFrames(pages, {
      content: p => p.record.cells.map(({ x,y,width,height }) => ({ type: 'rect', x,y,width,height, fill: '#123456' })),
    })
    expect(doc.pages).toHaveLength(2)
    expect(() => flow(['b','b','b','b'])).toThrow(/does not fit/)
    expect(layoutTableBands([], config)).toEqual([])
  })

  it('preserves the callback error and rejects invalid sizes and accumulation overflow', () => {
    const max = Number.MAX_VALUE
    expect(() => layoutTableBands([1], { rowHeight: 0, columns: [] })).toThrow(/columns/)
    for (const width of [NaN, Infinity, 0, -1]) {
      expect(() => layoutTableBands([0], { columns: [{width}], rowHeight: 1 })).toThrow(/width/)
    }
    for (const height of [NaN, Infinity, -1]) {
      expect(() => layoutTableBands([0], { columns: [{width: 1}], rowHeight: height })).toThrow(/record/)
      expect(() => layoutTableBands([0], { columns: [{width: 1, measureHeight: () => height}], rowHeight: 0 })).toThrow(/record/)
    }
    expect(() => layoutTableBands([1,2], { columns: [{width: 1, merge: () => true}], rowHeight: max })).toThrow(/depth/)
    expect(() => layoutTableBands([1,2], { columns: [{width: 1, merge() { throw new Error('source') }}], rowHeight: 1 })).toThrow('source')
  })
})

