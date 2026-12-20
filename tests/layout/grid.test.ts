import { describe, expect, it } from 'vitest'
import { layoutGrid, renderGrid, renderToPdf, PdfImporter, type GridItem, type GridMaster } from '../../src/index.js'

const master: GridMaster = { width: 110, height: 65, rows: 2, columns: 3,
  margins: { left: 7, right: 3, top: 1, bottom: 4 }, columnGap: 5, rowGap: 4 }
const records = Array.from({ length: 13 }, (_, i) => i)
const item = (r: GridItem) => r

describe('Grid point conversion', () => {
  it('keeps exact metric fits on both axes without accepting an actual overset', () => {
    const mm = 72 / 25.4
    const edge = 623.622
    const weights = Array(12).fill(1)
    for (const direction of ['ltr', 'rtl'] as const) {
      for (const extra of [{}, { columnWeights: weights, rowWeights: weights }]) {
        const master = { width: edge, height: edge, rows: 12, columns: 12, direction,
          margins: { left: 16 * mm, right: edge - 199 * mm, top: 16 * mm, bottom: edge - 199 * mm },
          rowGap: 5 * mm, columnGap: 5 * mm, ...extra }
        const plan = (size: number) => layoutGrid(Array(16).fill(null), {
          master, item: () => ({ minWidth: size }), measureHeight: () => size,
        })
        const exact = plan(42 * mm)
        expect(exact).toHaveLength(1)
        expect(exact[0]!.items.every(c => c.columnSpan === 3 && c.rowSpan === 3)).toBe(true)
        const larger = plan(42 * mm + 1e-9)
        expect(larger).toHaveLength(2)
        expect(larger[0]!.items.every(c => c.columnSpan === 4 && c.rowSpan === 4)).toBe(true)
      }
    }
  })
})

describe('Intrinsic grid widths', () => {
  const sheet = { width: 128, height: 40, columns: 3, rows: 2, columnGap: 4, columnWeights: [1,2,3] }
  it('honors gaps and explicit spans and rounds up only beyond the edge', () => {
    const master = { ...sheet, width: 68, columnWeights: [1,1,1] }
    for (const weighted of [master, { ...sheet, width: 68, columnWeights: [2,2,2] },
      { width: 68, height: 40, columns: 3, rows: 2, columnGap: 4 }]) {
      const pages = layoutGrid([20,44,44.00001,0], { master: weighted,
        item: (minWidth, i) => ({ minWidth, columnSpan: i === 3 ? 2 : 1 }) })
      expect(pages.map(p => p.items.map(v => v.width))).toEqual([[20,44,68],[44]])
    }
  })

  it('changes span after a reservation and measures height at the selected width', () => {
    for (const pagination of ['auto','compact'] as const) {
      const [p] = layoutGrid([45,60], { pagination,
        master: { ...sheet, reserved: [{ row: 0, column: 1 }] },
        item: minWidth => ({ minWidth }), measureHeight: (_,width) => 1200 / width })
      expect(p!.items.map(v => [v.row,v.column,v.width,v.height])).toEqual([[0,2,60,20],[1,0,64,20]])
    }
  })

  it('searches from the physical right edge across weighted columns and a column break', () => {
    const pages = layoutGrid([61,61,20], { master: { ...sheet, order:'column', direction:'rtl' },
      item: minWidth => ({ minWidth }) })
    expect(pages[0]!.items.map(v => [v.column,v.row,v.columnSpan,v.width])).toEqual([
      [1,0,2,104],[1,1,2,104],[0,0,1,20],
    ])
  })

  it('remeasures a repeated header on different facing masters and rejects bad minima', () => {
    const result = layoutGrid<GridItem>([{minWidth:100,repeatHeader:true},{columnSpan:3},{columnSpan:3}],
      { master: sheet, left: { ...sheet,columnWeights:[6,1,1],width:168 }, item })
    expect(result.map(p=>p.items[0]!.width)).toEqual([128,120])
    for (const minWidth of [-1, NaN, Infinity, 129])
      expect(() => layoutGrid([{minWidth}], {master:sheet,item})).toThrow(RangeError)
  })
})

describe('Weighted grid tracks', () => {
  const master = { width: 124, height: 62, columns: 2, rows: 2, columnGap: 4, rowGap: 2,
    columnWeights: [1, 2], rowWeights: [1, 2] }
  it('retries a narrow overset in the next column and recomputes spans from each row', () => {
    const seen: number[] = []
    const [page] = layoutGrid([45], { master, measureHeight(n, w) { seen.push(w); return Math.ceil(n / w) * 35 } })
    expect(seen).toEqual([40, 80])
    expect(page!.items[0]).toMatchObject({ x: 44, width: 80, rowSpan: 2, height: 62 })
    const [other] = layoutGrid([20, 20, 40, 40], { master, measureHeight: n => n })
    expect(other!.items.map(p => [p.row, p.y, p.height])).toEqual([[0,0,20],[0,0,20],[1,22,40],[1,22,40]])
  })

  it('uses physical track order with gaps, RTL, reservations, and a kept pair', () => {
    for (const pagination of ['compact', 'auto'] as const) {
      const [p] = layoutGrid<GridItem>([{ keepWithNext: 'track' }, {}, { columnSpan: 3 }], {
        pagination, item, master: { ...master, width: 132, columns: 3, margins: { left: 1, right: 3 },
          direction: 'rtl', columnWeights: [1, 2, 3], reserved: [{ row: 0, column: 2 }] },
      })
      expect(p!.items.map(c => [c.x,c.y,c.width,c.height])).toEqual([[25,0,40,20],[1,0,20,20],[1,22,128,40]])
    }
  })

  it('honors a minimum span and handles uneven rows in column order', () => {
    const pages = layoutGrid([1, 2, 3], { master: { ...master, order: 'column' },
      item: n => n === 1 ? { rowSpan: 2 } : {}, measureHeight: n => n === 2 ? 20.01 : 0 })
    expect(pages.map(p => p.items.map(t => t.rowSpan))).toEqual([[2,2],[1]])
  })

  it('rejects invalid or unrepresentable tracks on either axis', () => {
    for (const key of ['columnWeights', 'rowWeights']) {
      for (const weights of [[1], [], [2,0], [1,-1], [1,NaN], [Infinity,1], [1,Number.MIN_VALUE]]) {
        expect(() => layoutGrid([1], { master: { ...master, [key]: weights } })).toThrow(RangeError)
      }
    }
  })
})

describe('Grid pagination', () => {
  it('places records in source order and recomposes from the start after insertion or removal', () => {
    expect(layoutGrid([], { master })).toEqual([])
    for (const n of [1, 5, 6, 7, 12, 13]) {
      const pages = layoutGrid(records.slice(0, n), { master })
      expect(pages).toHaveLength(Math.ceil(n / 6))
      for (const [p, page] of pages.entries()) {
        for (const [i, cell] of page.items.entries()) {
          expect(cell).toMatchObject({ index: p * 6 + i, record: p * 6 + i,
            x: 7 + i % 3 * 35, y: 1 + Math.floor(i / 3) * 32, width: 30, height: 28 })
        }
      }
    }
    const changed = layoutGrid([-1, ...records.slice(0, 7), ...records.slice(9)], { master })
    expect(changed[1]!.items.map(c => c.record)).toEqual([5, 6, 9, 10, 11, 12])
  })

  it('supports first and facing masters, blank sides and right binding', () => {
    const first = { ...master, rows: 1, columns: 1 }
    const right = { ...master, columns: 2 }
    const pages = layoutGrid(records, { master, first, right, binding: 'right', startPageNumber: 4,
      item: r => r === 1 ? { breakBefore: 'right' } : {} })
    expect(pages.map(p => [p.number, p.side, p.items.length])).toEqual([
      [4, 'right', 1], [5, 'left', 0], [6, 'right', 4], [7, 'left', 6], [8, 'right', 2],
    ])
    expect(pages[2]!.items[0]!.width).toBe(47.5)
  })

  it('places multi-cell features around physical exclusions and never backfills holes', () => {
    const sheet = { ...master, reserved: [{ row: 0, column: 1 }] }
    const result = layoutGrid<GridItem>([{ columnSpan: 2 }, {}, {}], { master: sheet, item })
    expect(result[0]!.items.map(c => [c.row, c.column, c.width])).toEqual([[1, 0, 65], [1, 2, 30]])
    expect(result[1]!.items[0]!.index).toBe(2)
  })

  it('flows down columns from the right, keeping a heading off the final line', () => {
    const sheet = { ...master, order: 'column' as const, direction: 'rtl' as const }
    const pages = layoutGrid<GridItem>([{}, { keepWithNext: 'track' }, {}, { rowSpan: 2 }, {}], { master: sheet, item })
    expect(pages[0]!.items.map(c => [c.column, c.row, c.height])).toEqual([
      [2, 0, 28], [1, 0, 28], [1, 1, 28], [0, 0, 60],
    ])
    expect(pages[1]!.items[0]!.index).toBe(4)
  })

  it('rolls back linked records before moving the complete unit to the next page', () => {
    const calls: number[] = []
    const result = layoutGrid(records.slice(0, 7), { master, item(r) {
      calls.push(r)
      return r === 4 ? { keepWithNext: 'page' } : r === 5 ? { keepWithNext: 'track' } : {}
    } })
    expect(calls).toEqual(records.slice(0, 7))
    expect(result.map(p => p.items.map(c => c.index))).toEqual([[0, 1, 2, 3], [4, 5, 6]])
    expect(result[1]!.items.map(c => c.column)).toEqual([0, 1, 2])
  })

  it('applies explicit track breaks without skipping an empty track', () => {
    const result = layoutGrid<GridItem>([{}, { breakBefore: 'track' }, {}, {}, { breakBefore: 'track' },
      { breakBefore: 'page' }], { master, item })
    expect(result.map(p => p.items.map(c => [c.row, c.column]))).toEqual([
      [[0, 0], [1, 0], [1, 1], [1, 2]], [[0, 0]], [[0, 0]],
    ])
  })

  it('respects spanning exclusions and physical column numbers in right-to-left reading order', () => {
    const result = layoutGrid<GridItem>([{ columnSpan: 2, rowSpan: 2 }, {}], {
      master: { ...master, direction: 'rtl', reserved: [{ row: 0, column: 0, rowSpan: 2 }] }, item,
    })
    expect(result[0]!.items[0]).toMatchObject({ column: 1, x: 42, width: 65, height: 60 })
    expect(result[1]!.items[0]!.column).toBe(2)
  })

  it('rejects overset records, conflicting constraints and invalid grids', () => {
    for (const m of [{ rows: 0 }, { columns: 1.5 }, { rowGap: -1 }, { width: NaN }, { height: 9 },
      { reserved: [{ row: 1, column: 2, rowSpan: 2 }] }]) {
      expect(() => layoutGrid([1], { master: { ...master, ...m } })).toThrow(RangeError)
    }
    expect(() => layoutGrid([1], { master, startPageNumber: 0 })).toThrow(/number/)
    expect(() => layoutGrid<GridItem>([{ rowSpan: 0 }], { master, item })).toThrow(/span/)
    expect(() => layoutGrid<GridItem>([{}, { rowSpan: 3 }], { master, item })).toThrow(/records 1.*page 2/)
    expect(() => layoutGrid<GridItem>([{ keepWithNext: 'page' }, { breakBefore: 'page' }],
      { master, item })).toThrow(/Conflicting/)
    expect(() => layoutGrid([1, 2, 3, 4], { master, item: () => ({ keepWithNext: 'track' }) })).toThrow(/do not fit/)
  })

  it('renders each committed item once with local coordinates, decorations and real PDF pages', () => {
    const plan = layoutGrid(records, { master })
    const painted: number[] = []
    const doc = renderGrid(plan, {
      clip: true,
      background: () => [{ type: 'rect', x: 0, y: 0, width: 110, height: 65, fill: '#ffffff' }],
      content(cell) {
        painted.push(cell.index)
        return [{ type: 'rect', x: 1, y: 1, width: 10, height: 12, fill: '#223344' }]
      },
      foreground: (page, count) => [{ type: 'rect', x: 0, y: 60, width: page.number / count * 90, height: 1, fill: '#000000' }],
    })
    expect(painted).toEqual(records)
    expect(doc.pages[1]!.children[2]).toMatchObject({ type: 'group', x: 42, y: 1, clip: true,
      children: [{ x: 1, y: 1 }] })
    expect(doc.pages[1]!.children.at(-1)).toMatchObject({ width: 60 })
    expect(PdfImporter.open(renderToPdf(doc, { fonts: {} })).pageCount).toBe(3)
  })
})

it('selects page masters before filling the next page, independently of record boundaries', () => {
  const sequence: string[] = []
  const pages = layoutGrid(records, {
    startPageNumber: 2,
    master(number, side) {
      sequence.push(number + side)
      return number % 3 === 0 ? { ...master, rows: 1 } : master
    },
  })
  expect(sequence).toEqual(['2left', '3right', '4left'])
  expect(pages.map(p => p.items.length)).toEqual([6, 3, 4])
  expect(pages[1]!.items[0]!.height).toBe(60)
})

it('preserves source order, coverage and cell separation for mixed footprints and reservations', () => {
  for (const direction of ['ltr', 'rtl'] as const) for (const order of ['row', 'column'] as const) {
    const sheet = { width: 360, height: 500, rows: 9, columns: 6, rowGap: 2, columnGap: 4, direction, order,
      reserved: [{ row: 0, column: 1, columnSpan: 2 }, { row: 4, column: 4, rowSpan: 2 }] }
    const entries = Array.from({ length: 1200 }, (_, id) => ({ id, rowSpan: 1 + id % 3, columnSpan: 1 + id % 2 }))
    const pages = layoutGrid(entries, { master: sheet, item })
    expect(pages.flatMap(p => p.items.map(c => c.record.id))).toEqual(entries.map(r => r.id))
    for (const page of pages) {
      const occupied = new Set([1, 2, 28, 34])
      for (const c of page.items) {
        expect(c.x + c.width).toBeLessThanOrEqual(sheet.width + 1e-8)
        expect(c.y + c.height).toBeLessThanOrEqual(sheet.height + 1e-8)
        for (let y = c.row; y < c.row + c.rowSpan; y++) for (let x = c.column; x < c.column + c.columnSpan; x++) {
          expect(occupied.has(y * sheet.columns + x)).toBe(false)
          occupied.add(y * sheet.columns + x)
        }
      }
    }
  }
})

describe('Repeated grid headings', () => {
  it('carries a section over a page, replaces its heading, and never changes source identity', () => {
    const calls: number[] = []
    const pages = layoutGrid(records, { master, item(record) {
      calls.push(record)
      return record === 0 || record === 8 ? { repeatHeader: true, keepWithNext: 'track' } : {}
    } })
    expect(calls).toEqual(records)
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([
      [0, 1, 2, 3, 4, 5], [0, 6, 7, 8, 9, 10], [8, 11, 12],
    ])
    expect(pages.flatMap(p => p.items.filter(c => !c.repeated).map(c => c.record))).toEqual(records)
  })

  it('does not repeat a previous heading before a new section or on a blank page', () => {
    const pages = layoutGrid<GridItem>([
      { repeatHeader: true, keepWithNext: 'page' }, {}, { breakBefore: 'right' },
      { breakBefore: 'page', repeatHeader: false }, {},
    ], { master, item })
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0, 1], [], [0, 2], [3, 4]])
  })

  it('repeats a spanning heading on a fresh page without adding a second track break', () => {
    const pages = layoutGrid<GridItem>([
      { repeatHeader: true, columnSpan: 3 }, {}, {}, {}, { breakBefore: 'track' },
    ], { master, item })
    expect(pages[1]!.items[0]).toMatchObject({ index: 0, repeated: true, width: 100 })
    expect(pages[1]!.items[1]).toMatchObject({ index: 4, row: 1, column: 0 })
  })

  it('reports overset if the continuing master cannot hold the heading and first item', () => {
    expect(() => layoutGrid<GridItem>([{ repeatHeader: true }, {}, {}, {}, {}, {}, {}],
      { master, left: { ...master, columns: 1, rows: 1 }, item })).toThrow(/records 6.*page 2/)
  })
})

describe('Measured grid records', () => {
  const tracks = { width: 110, height: 94, columns: 2, rows: 3, columnGap: 10, rowGap: 2 }

  it('counts internal gaps, exact boundaries and declared minimum spans', () => {
    const pages = layoutGrid([0, 62, 62.01, 30], {
      master: tracks,
      item: (_, index) => index === 3 ? { rowSpan: 2 } : {},
      measureHeight: value => value,
    })
    const cells = pages.flatMap(p => p.items)
    expect(cells.map(c => c.rowSpan)).toEqual([1, 2, 3, 2])
    expect(cells.map(c => c.height)).toEqual([30, 62, 94, 62])
    expect(pages.map(p => p.items.length)).toEqual([2, 2])
  })

  it('remeasures a kept pair on the next facing master at its new spanned width', () => {
    const seen: number[][] = []
    const pages = layoutGrid([1, 1, 8], {
      master: tracks, left: { ...tracks, width: 210 },
      item: (_, i) => i === 1 ? { keepWithNext: 'page', columnSpan: 2 } : { columnSpan: 2 },
      measureHeight(lines, width, index) {
        seen.push([index, width])
        return Math.ceil(lines * 40 / width) * 30
      },
    })
    expect(seen).toEqual([[0, 110], [1, 110], [2, 110], [1, 210], [2, 210]])
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0], [1, 2]])
    expect(pages[1]!.items[1]).toMatchObject({ width: 210, height: 62, y: 32 })
  })

  it('measures once across failed track attempts and repaginates on a data change', () => {
    const seen: number[] = []
    const options = {
      master: tracks,
      item: (_: number, i: number): GridItem => i === 1 ? { keepWithNext: 'track' } : {},
      measureHeight: (value: number, _width: number, i: number) => {
        seen.push(i)
        return value
      },
    }
    const pages = layoutGrid([30, 62, 30, 30], options)
    expect(seen).toEqual([0, 1, 2, 3])
    expect(pages).toHaveLength(1)
    expect(pages[0]!.items[1]!.row).toBe(1)
    expect(layoutGrid([30, 63, 30, 30], options)).toHaveLength(2)
  })

  it('recomputes the required span when the new master changes only row pitch', () => {
    const pages = layoutGrid([94, 94, 60], {
      master: tracks, left: { ...tracks, height: 184 }, measureHeight: value => value,
    })
    expect(pages[1]!.items[0]).toMatchObject({ rowSpan: 1, height: 60 })
  })

  it('rejects invalid measurements and reports overset for a single indivisible record', () => {
    for (const height of [-1, Infinity, NaN]) {
      expect(() => layoutGrid([height], { master: tracks, measureHeight: v => v })).toThrow(/height.*record 0/)
    }
    expect(() => layoutGrid([95], { master: tracks, measureHeight: v => v })).toThrow(/records 0.*page 1/)
  })
})

describe('Compact grid pagination', () => {
  it('moves a whole group when an early start would cost a second heading', () => {
    const items = ['a', 'b', 'c', 'd', 'heading', 'e', 'f']
    const policy = (value: string): GridItem =>
      value === 'heading' ? { repeatHeader: true, keepWithNext: 'track' } : {}
    const sequential = layoutGrid(items, { master, item: policy })
    const calls: string[] = []
    const pages = layoutGrid(items, { master, pagination: 'compact', item(value) {
      calls.push(value)
      return policy(value)
    } })
    expect(calls).toEqual(items)
    expect(sequential[1]!.items.map(c => c.record)).toEqual(['heading', 'f'])
    expect(pages.map(p => p.items.map(c => c.record))).toEqual([items.slice(0, 4), items.slice(4)])
    expect(pages.flatMap(p => p.items).every(c => !c.repeated)).toBe(true)
  })

  it('retains the shortest book even when an extra heading is needed', () => {
    const items: GridItem[] = [{}, {}, {}, { keepWithNext: 'page', repeatHeader: true }, {}, {}, {}, {},
      { repeatHeader: false }, {}, {}]
    const pages = layoutGrid(items, { master, item, pagination: 'compact' })
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0, 1, 2, 3, 4, 5], [3, 6, 7, 8, 9, 10]])
    expect(pages[1]!.items[0]!.repeated).toBe(true)
    const drawn: number[] = []
    renderGrid(pages, { content(c) { drawn.push(c.index); return [] } })
    expect(drawn).toEqual([0, 1, 2, 3, 4, 5, 3, 6, 7, 8, 9, 10])
  })

  it('obeys sides, forced pages and independent track chains', () => {
    const sheet = { ...master, order: 'column' as const, direction: 'rtl' as const }
    const items: GridItem[] = [
      { breakBefore: 'right', keepWithNext: 'track', repeatHeader: true }, {},
      { breakBefore: 'track', keepWithNext: 'track' }, {},
      { breakBefore: 'right' }, { breakBefore: 'page', repeatHeader: false },
    ]
    const pages = layoutGrid(items, { master: sheet, binding: 'right', item, pagination: 'compact' })
    expect(pages.map(p => [p.side, p.items.map(c => c.index)])).toEqual([
      ['left', []], ['right', [0, 1, 2, 3]], ['left', []], ['right', [0, 4]], ['left', [5]],
    ])
    expect(pages[1]!.items.map(c => [c.row, c.column])).toEqual([[0, 2], [1, 2], [0, 1], [1, 1]])
  })

  it('looks ahead across unequal masters when the sequential continuation cannot fit', () => {
    const items: GridItem[] = [{}, {}, { columnSpan: 2 }, { rowSpan: 2 }]
    const narrow = { width: 20, height: 40, columns: 1, rows: 2 }
    const wide = { width: 90, height: 40, columns: 3, rows: 2 }
    const calls: number[] = []
    const pages = layoutGrid(items, { item, pagination: 'compact', first: { ...wide, rows: 1 },
      master(number) {
        calls.push(number)
        return number === 2 ? narrow : wide
      },
      measureHeight: (_, width) => width === 20 ? 40 : 20,
    })
    expect(calls).toEqual([2, 3])
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0], [1], [2, 3]])
    expect(pages[1]!.items[0]).toMatchObject({ width: 20, height: 40, rowSpan: 2 })
  })

  it('selects the same breaks as exhaustive enumeration with reserved cells and repeated headings', () => {
    // Independently enumerate cuts in a stream of unit items. A repeated
    // heading consumes one slot on continuations. Each side has its own capacity.
    for (let mask = 0; mask < 256; mask++) {
      const flags = [true, ...Array.from({ length: 8 }, (_, i) => !!(mask & (1 << i)))]
      const scores: number[][] = []
      function enumerate(start: number, copies: number, ends: number[]): void {
        if (start === flags.length) {
          scores.push([ends.length, copies, ...ends.map(i => -i)])
          return
        }
        const copy = Number(!flags[start])
        const limit = Math.min(flags.length, start + (ends.length % 2 ? 5 : 4) - copy)
        for (let i = start + 1; i <= limit; i++) enumerate(i, copies + copy, [...ends, i])
      }
      enumerate(0, 0, [])
      scores.sort((a, b) => {
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i]! - b[i]!
        return 0
      })
      const pages = layoutGrid(flags, { master: { ...master, reserved: [{ row: 0, column: 0 }] },
        right: { ...master, reserved: [{ row: 0, column: 0, columnSpan: 2 }] },
        pagination: 'compact', item: header => header ? { repeatHeader: true } : {} })
      const cells = pages.flatMap(p => p.items)
      expect(cells.filter(c => !c.repeated).map(c => c.index)).toEqual(flags.map((_, i) => i))
      const score = [pages.length, cells.length - flags.length,
        ...pages.map(p => -1 - p.items[p.items.length - 1]!.index)]
      expect(score).toEqual(scores[0])
    }
  })

  it('balances pages including the last one and keeps candidate membership stable', () => {
    const trials: { size: number, cells: { index: number }[] }[] = []
    const pages = layoutGrid(records, { master, pagination: 'compact', pagePenalty(page, last) {
      expect(last).toBe(page.items[page.items.length - 1]!.index === records.length - 1)
      trials.push({ size: page.items.length, cells: page.items })
      return (6 - page.items.length) ** 2
    } })
    expect(pages.map(p => p.items.length)).toEqual([5, 4, 4])
    expect(trials.length).toBeGreaterThan(3)
    expect(trials.every(t => t.size === t.cells.length)).toBe(true)
    expect(layoutGrid(records, { master, pagination: 'compact' }).map(p => p.items.length)).toEqual([6, 6, 1])
  })

  it('carries costs past blank sides while respecting page and heading priorities', () => {
    const sheet = { ...master, columns: 2 }
    const source: GridItem[] = [{}, {}, {}, {}, {}, { breakBefore: 'left' }]
    const plan = layoutGrid(source, { master: sheet, item, pagination: 'compact',
      pagePenalty(page, last) {
        expect(page.items.length).toBeGreaterThan(0)
        return !last && page.items.length !== 3 ? 1 : 0
      } })
    expect(plan.map(p => p.items.length)).toEqual([3, 2, 0, 1])
    const headings: GridItem[] = [{}, {}, {}, {}, { repeatHeader: true, keepWithNext: 'track' }, {}, {}]
    const noCopy = layoutGrid(headings, { master, item, pagination: 'compact',
      pagePenalty: page => page.number === 1 && page.items.length < 6 ? 1000 : 0 })
    expect(noCopy.map(p => p.items.length)).toEqual([4, 3])
    const full = layoutGrid(records.slice(0, 6), { master, pagination: 'compact',
      pagePenalty: page => page.items.length === 6 ? 1000 : 0 })
    expect(full).toHaveLength(1)
  })

  it('scores measured spans and honors kept pairs under reversed binding', () => {
    const source: GridItem[] = [{ columnSpan: 2 }, {}, { keepWithNext: 'track' }, {}, {}, {}, {}]
    const pages = layoutGrid(source, { master, item, pagination: 'compact', binding: 'right',
      measureHeight: (_, __, i) => i === 0 ? 35 : 20,
      pagePenalty: page => {
        if (page.side === 'right') return 0
        expect(page.items[0]).toMatchObject({ rowSpan: 2, columnSpan: 2 })
        return page.items.length - 1
      } })
    expect(pages.map(p => p.items.map(t => t.index))).toEqual([[0], [1, 2, 3, 4, 5, 6]])
  })

  it('matches every possible partition of short streams with alternating capacities and costs', () => {
    for (let seed = 0; seed < 128; seed++) {
      const data = Array.from({ length: 8 }, (_, i) => i === 0 || !!(seed & (1 << (i - 1))))
      let best: number[] | undefined
      for (let cuts = 0; cuts < 128; cuts++) {
        const ends: number[] = []
        let from = 0, copies = 0, penalty = 0
        for (let end = 1; end <= data.length; end++) {
          if (end !== data.length && !(cuts & (1 << (end - 1)))) continue
          const copy = Number(!data[from])
          const used = end - from + copy
          const cap = ends.length % 2 ? 4 : 5
          if (used > cap) break
          copies += copy
          penalty += (cap - used) ** 2 + (end === data.length ? copy : 0)
          ends.push(-end)
          from = end
        }
        if (from !== data.length) continue
        const score = [ends.length, copies, penalty, ...ends]
        const first = best && score.findIndex((x, i) => x !== best![i])
        if (!best || (first !== undefined && first >= 0 && score[first]! < best[first]!)) best = score
      }
      const pages = layoutGrid(data, { master: { ...master, columns: 2 },
        right: { ...master, reserved: [{ row: 1, column: 0 }] },
        pagination: 'compact', item: heading => heading ? { repeatHeader: true } : {},
        pagePenalty: (page, last) => ((page.side === 'right' ? 5 : 4) - page.items.length) ** 2 +
          Number(last && !!page.items[0]!.repeated) })
      expect(pages.map(p => -1 - p.items[p.items.length - 1]!.index)).toEqual(best!.slice(3))
    }
  })

  it('rejects invalid costs and propagates callback errors', () => {
    expect(() => layoutGrid(records, { master, pagePenalty: () => 0 })).toThrow(/compact/)
    for (const n of [-1, NaN, Infinity, Number.MAX_VALUE]) {
      expect(() => layoutGrid(records, { master, pagination: 'compact', pagePenalty: () => n })).toThrow(/penalty/)
    }
    expect(() => layoutGrid(records, { master, pagination: 'compact',
      pagePenalty() { throw new Error('policy failed') } })).toThrow('policy failed')
  })

  it('rejects invalid input, conflicting instructions and overset', () => {
    const config = { master, item, pagination: 'compact' as const }
    expect(layoutGrid([], config)).toEqual([])
    expect(() => layoutGrid([{ rowSpan: 0 }], config)).toThrow(/record 0/)
    expect(() => layoutGrid([{ keepWithNext: 'track' }, { breakBefore: 'track' }], config)).toThrow(/Conflicting/)
    expect(() => layoutGrid([{}, { rowSpan: 3 }], config)).toThrow(/records 1–1/)
  })
})

describe('Grid tracks with common labels', () => {
  const sm = ['S', 'M'] as const
  const sml = ['S', 'M', 'L'] as const
  const sl = ['S', 'L'] as const
  const a = { trackLabels: sm }
  const b = { trackLabels: sl }

  it('checks the longest prefix even across unconstrained or shorter records', () => {
    const data = [a, {}, { trackLabels: ['S'] }, b, { trackLabels: [] }, a]
    for (const pagination of ['auto', 'compact'] as const) {
      const pages = layoutGrid(data, { master: { ...master, columns: 5 }, pagination, item })
      expect(pages.map(p => p.items.map(c => [c.row, c.column]))).toEqual([
        [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1]], [[0, 0]],
      ])
    }
  })

  it('extends a short prefix and repaginates after changing the source order', () => {
    const data = [{ trackLabels: ['S'] }, a, { trackLabels: sml }, b]
    const opts = { master, item }
    expect(layoutGrid(data, opts)[0]!.items.map(c => c.row)).toEqual([0, 0, 0, 1])
    const pages = layoutGrid([a, b, a], opts)
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0, 1], [2]])
    expect(layoutGrid([a, a], opts)[0]!.items.map(c => c.row)).toEqual([0, 0])
  })

  it('honors column order, right-to-left spans, and physical reservations', () => {
    const sheet: GridMaster = { ...master, order: 'column', direction: 'rtl',
      reserved: [{ row: 0, column: 0 }] }
    const [page] = layoutGrid([{ ...a, columnSpan: 2 }, b], { master: sheet, item })
    expect(page!.items.map(c => [c.row, c.column])).toEqual([[0, 1], [1, 0]])
  })

  it('applies labels to all rows occupied by measured items', () => {
    const pages = layoutGrid([a, b], { master, item, measureHeight: (_, w, i) => i ? 10 : w + 1 })
    expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0], [1]])
    expect(pages[0]!.items[0]!.rowSpan).toBe(2)
  })

  it('restores constraints when retrying a linked pair on another track', () => {
    const data: GridItem[] = [{}, { ...a, keepWithNext: 'track' }, { ...a, columnSpan: 2 }, b]
    const pages = layoutGrid(data, { master, item })
    expect(pages[0]!.items.map(c => [c.row, c.column])).toEqual([[0, 0], [1, 0], [1, 1]])
    expect(pages[1]!.items[0]!.record).toBe(b)
    expect(() => layoutGrid([{ ...a, keepWithNext: 'track' }, b], { master, item })).toThrow()
  })

  it('repeats constrained headings and clears them at a section boundary', () => {
    const data: GridItem[] = [{ ...a, repeatHeader: true, keepWithNext: 'track' }, a, a, a, a, a, a,
      { ...b, repeatHeader: false }]
    const pages = layoutGrid(data, { master, item })
    expect(pages[1]!.items.map(c => [c.index, c.row])).toEqual([[0, 0], [6, 0], [7, 1]])
    expect(pages[1]!.items[0]!.repeated).toBe(true)
  })

  it('matches independently packed rows for every six-item sequence over three label sets', () => {
    const options = [{ trackLabels: ['A'] }, { trackLabels: ['A', 'B'] }, { trackLabels: ['A', 'C'] }]
    for (let n = 0; n < 729; n++) {
      const input = Array.from({ length: 6 }, (_, i) => options[Math.floor(n / 3 ** i) % 3]!)
      let row = 0
      let column = 0
      let second: string | undefined
      const expected = input.map(({ trackLabels }) => {
        if (column === 3 || (second && trackLabels[1] && trackLabels[1] !== second)) {
          row++
          column = 0
          second = undefined
        }
        second ??= trackLabels[1]
        return [row, column++]
      })
      const pages = layoutGrid(input, { master, item })
      expect(pages.flatMap((p, i) => p.items.map(c => [2 * i + c.row, c.column]))).toEqual(expected)
    }
  })
})

describe('Spanning an entire grid axis', () => {
  for (const pagination of ['auto', 'compact'] as const) {
    for (const direction of ['ltr', 'rtl'] as const) {
      it(`resolves repeated headings on facing masters in ${pagination} ${direction}`, () => {
        const spec: GridItem = { columnSpan: 'all', repeatHeader: true, keepWithNext: 'page' }
        const records: GridItem[] = [spec, {}, {}, {}, {}, {}]
        const pages = layoutGrid(records, {
          pagination, item, master: { ...master, direction, columnWeights: [2, 1, 1] },
          left: { ...master, width: 90, columns: 2, direction },
          measureHeight: (r, w) => r === spec ? w / 5 : 10,
        })
        expect(pages.map(p => p.items.map(c => c.index))).toEqual([[0, 1, 2, 3], [0, 4, 5]])
        expect(pages[0]!.items[0]).toMatchObject({ column: 0, columnSpan: 3, width: 100, x: 7 })
        expect(pages[1]!.items[0]).toMatchObject({ column: 0, columnSpan: 2, width: 80, repeated: true })
        expect(spec.columnSpan).toBe('all')
      })
      it(`skips occupied columns for a full-height sidebar in ${pagination} ${direction}`, () => {
        const pages = layoutGrid<GridItem>([{ rowSpan: 'all' }, {}], {
          pagination, item, master: { ...master, direction, order: 'column', rowWeights: [3, 1],
            reserved: [{ row: 1, column: direction === 'rtl' ? 2 : 0 }] },
        })
        expect(pages[0]!.items[0]).toMatchObject({ height: 60, column: 1, row: 0, rowSpan: 2 })
        expect(pages[0]!.items[1]!.column).toBe(direction === 'rtl' ? 0 : 2)
      })
    }
    it(`preserves overset and exclusion checks in ${pagination}`, () => {
      const all: GridItem = { rowSpan: 'all', columnSpan: 'all' }
      expect(layoutGrid<GridItem>([{}, all, {}], { master, pagination, item }).map(p => p.items.length)).toEqual([1, 1, 1])
      expect(() => layoutGrid([all], { master, pagination, item, measureHeight: () => 61 })).toThrow(/fit/)
      expect(() => layoutGrid([{ ...all, minWidth: 101 }], { master, pagination, item })).toThrow(/fit/)
      expect(() => layoutGrid([all], { master: { ...master, reserved: [{ row: 1, column: 1 }] }, pagination, item })).toThrow(/fit/)
      expect(() => layoutGrid<GridItem>([{ columnSpan: 'auto' as 'all' }], { master, pagination, item })).toThrow(/span/)
    })
  }
})
