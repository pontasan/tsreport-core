import { describe, expect, it } from 'vitest'
import {
  layoutSpreads,
  renderSpreads,
  type SpreadOptions,
  type SpreadItem,
} from '../../src/layout/spreads.js'

const master = {
  width: 50,
  height: 60,
  top: 4,
  bottom: 6,
  columns: [
    { x: 3, width: 20 },
    { x: 25, width: 19 },
    { x: 55, width: 20 },
    { x: 77, width: 17 },
  ],
}
type Item = SpreadItem & { h: number }
const config: SpreadOptions<Item> = { master, item: (r) => r, measureHeight: (r) => r.h }

describe('paired-page placement', () => {
  it('reserves the entire spanning item, then fills left and right independently', () => {
    const rows = [
      { h: 20, columnSpan: 3 },
      { h: 32 },
      { h: 10, columnSpan: 2, gapBefore: 2 },
      { h: 8 },
      { h: 12, columnSpan: 4 },
      { h: 1, column: 0 },
    ]
    const pages = layoutSpreads(rows, config)
    expect(pages.map((p) => [p.number, p.side])).toEqual([
      [2, 'left'],
      [3, 'right'],
    ])
    expect(pages.map((p) => p.items.map((i) => [i.index, i.column, i.x, i.y, i.width, i.offset]))).toEqual([
      [
        [0, 0, 3, 4, 47, 0],
        [2, 0, 3, 26, 41, 0],
        [4, 0, 3, 36, 47, 0],
        [5, 0, 3, 48, 20, 0],
      ],
      [
        [0, 0, 0, 4, 25, 47],
        [1, 3, 27, 4, 17, 0],
        [3, 2, 5, 24, 20, 0],
        [4, 0, 0, 36, 44, 47],
      ],
    ])
  })

  it('changes reading order and tie direction without mirroring item coordinates', () => {
    const pages = layoutSpreads([{ h: 12 }, { h: 4, column: 1, columnSpan: 2 }], {
      ...config,
      binding: 'right',
      startPageNumber: 8,
    })
    expect(pages.map((p) => p.side)).toEqual(['right', 'left'])
    expect(pages[0]!.items.map((t) => t.column)).toEqual([3, 1])
    expect(pages[0]!.items[1]).toMatchObject({ offset: 25, width: 25, fullWidth: 50 })
    expect(pages[1]!.items[0]).toMatchObject({ offset: 0, x: 25 })
    const doc = renderSpreads(pages, {
      background: (page) => [{ type: 'rect', x: 0, y: 0, width: page.master.width, height: 60 }],
      content: (item) => [{ type: 'rect', x: 1, y: 1, width: item.fullWidth - 2, height: 2 }],
    })
    expect(doc.pages[0]!.children[2]).toMatchObject({
      x: 0,
      width: 25,
      clip: true,
      children: [{ x: -25, width: 50, children: [{ x: 1, width: 48 }] }],
    })
  })

  it('backtracks within a keep chain and retries it on an empty spread when necessary', () => {
    const records = [
      { h: 45, keepWithNext: true },
      { column: 0, h: 10 },
    ]
    const p = layoutSpreads(records, config)
    expect(p[0]!.items.map((v) => v.column)).toEqual([1, 0])
    const changed = layoutSpreads([{ h: 48, columnSpan: 4 }, ...records], config)
    expect(changed.map((p) => p.items.map((i) => i.index))).toEqual([[0], [0], [1, 2], []])
    expect(changed[2]!.items.map((v) => v.y)).toEqual([4, 4])
  })

  it('measures at every candidate width, skips oversized columns and observes explicit turns', () => {
    const pages = layoutSpreads([{ h: 0 }, { h: 0, breakBefore: 'spread' }], {
      ...config,
      measureHeight: (_, width) => (width < 20 ? 52 : 50),
    })
    expect(pages.map((p) => p.items.map((i) => i.column))).toEqual([[0], [], [0], []])
    expect(layoutSpreads([], config)).toEqual([])
  })

  it('never duplicates a block ending at the seam and splits an individual crossing track', () => {
    const pages = layoutSpreads([{ h: 2 }, { h: 2, column: 1 }], {
      ...config,
      master: {
        ...master,
        columns: [
          { x: 0, width: 50 },
          { x: 50, width: 50 },
        ],
      },
    })
    expect(pages.map((p) => p.items.map((t) => t.width))).toEqual([[50], [50]])
    const crossing = layoutSpreads([{ h: 2 }], {
      ...config,
      master: { ...master, columns: [{ x: 45, width: 15 }] },
    })
    expect(crossing.map((p) => p.items.map((t) => [t.width, t.offset]))).toEqual([[[5, 0]], [[10, 5]]])
  })

  it('validates geometry, start side, runs, callback output and propagation', () => {
    const one = [{ h: 2 }]
    for (const startPageNumber of [-2, 1, 3, 4.5]) {
      expect(() => layoutSpreads(one, { ...config, startPageNumber })).toThrow(/even/)
    }
    for (const columns of [
      [],
      [{ x: 4, width: 97 }],
      [
        { x: 4, width: 5 },
        { x: 8, width: 3 },
      ],
      [{ x: NaN, width: 4 }],
    ]) {
      expect(() => layoutSpreads(one, { ...config, master: { ...master, columns } })).toThrow(/spread/)
    }
    for (const extra of [
      { gapBefore: -1 },
      { column: 4 },
      { column: 2.1 },
      { columnSpan: 0 },
      { columnSpan: 5 },
      { h: NaN },
      { h: 0 },
      { h: 55 },
    ]) {
      expect(() => layoutSpreads([{ h: 1, ...extra }], config)).toThrow(/record/)
    }
    expect(() =>
      layoutSpreads(
        [
          { h: 1, keepWithNext: true },
          { h: 1, breakBefore: 'spread' },
        ],
        config,
      ),
    ).toThrow(/Conflicting/)
    expect(() =>
      layoutSpreads(one, {
        ...config,
        measureHeight() {
          throw new Error('font')
        },
      }),
    ).toThrow('font')
  })
})
