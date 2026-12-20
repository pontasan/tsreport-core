import { describe, expect, it } from 'vitest'
import { layoutGrid, layoutStack, renderGrid, type StackItem, type StackPacking } from '../../src/index.js'

const square = { width: 10, height: 10 }
const three = [square, square, square]

describe('Main-axis margins', () => {
  it('reserves fixed edges and gaps before sharing space between automatic margins', () => {
    const items: StackItem[] = [{ ...square, marginBefore: 3, marginAfter: 'auto' },
      { ...square, marginBefore: 'auto', marginAfter: 'auto' }, { ...square, marginAfter: 5 }]
    for (const direction of ['row', 'column', 'row-reverse', 'column-reverse'] as const) {
      const row = direction.startsWith('row')
      const plan = layoutStack(items, { direction, gap: 2, justify: 'end', [row ? 'width' : 'height']: 72 })
      expect(row ? plan.requiredWidth : plan.requiredHeight).toBe(42)
      expect(plan.items.map(i => row ? i.x : i.y)).toEqual(direction.endsWith('reverse') ? [59, 27, 5] : [3, 35, 57])
    }
  })

  it('wraps kept items with both margins and allocates free space on each line', () => {
    const items: StackItem[] = [{ ...square, marginBefore: 'auto' },
      { ...square, marginBefore: 2, marginAfter: 1, keepWithNext: true },
      { ...square, marginBefore: 1, marginAfter: 'auto' },
      { ...square, breakBefore: true, marginBefore: 'auto', marginAfter: 'auto' }]
    const line = layoutStack(items, { width: 35, gap: 1, wrap: true, justify: 'space-around' })
    expect(line.items.map(p => [p.line, p.x])).toEqual([[0,25],[1,2],[1,15],[2,12.5]])
    expect(line.requiredWidth).toBe(25)
    expect(layoutStack(items, { width: 36, gap: 1, wrap: true }).lineCount).toBe(2)
  })

  it('retains fixed margins on overflow and measures automatic edges as zero', () => {
    const items: StackItem[] = [{ ...square, marginBefore: 'auto', marginAfter: 4 }]
    expect(layoutStack(items).width).toBe(14)
    expect(() => layoutStack(items, { width: 13 })).toThrow(RangeError)
    expect(layoutStack(items, { width: 13, overflow: 'visible' }).items[0]!.x).toBe(0)
    expect(layoutStack(items, { width: 13, overflow: 'visible', direction: 'row-reverse' }).items[0]!.x).toBe(3)
    for (const margin of [-0.1, NaN, Infinity]) {
      expect(() => layoutStack([{ ...square, marginBefore: margin }])).toThrow(RangeError)
      expect(() => layoutStack([{ ...square, marginAfter: margin }])).toThrow(RangeError)
    }
  })
})

describe('Measured stacks', () => {
  it('sizes a mixed type line by both ascenders and descenders', () => {
    const boxes = [{ width: 20, height: 12, baseline: 11 }, { width: 6, height: 8, baseline: 4 },
      { width: 7, height: 5, align: 'center' as const }]
    const result = layoutStack(boxes, { align: 'baseline', gap: 2 })
    expect(result).toMatchObject({ width: 37, height: 15, requiredHeight: 15, lineCount: 1 })
    expect(result.items.map(p => [p.x, p.y])).toEqual([[0, 0], [22, 7], [30, 5]])
  })

  it('distributes free space in addition to a minimum gap', () => {
    const cases: [StackPacking, number[]][] = [
      ['start', [0, 12, 24]], ['end', [24, 36, 48]], ['center', [12, 24, 36]],
      ['space-between', [0, 24, 48]], ['space-around', [4, 24, 44]], ['space-evenly', [6, 24, 42]],
    ]
    for (const [justify, expected] of cases) {
      expect(layoutStack(three, { width: 58, gap: 2, justify }).items.map(p => p.x)).toEqual(expected)
      const reversed = layoutStack(three, { height: 58, direction: 'column-reverse', gap: 2, justify })
      expect(reversed.items.map(p => p.y)).toEqual(expected.map(v => 48 - v))
    }
  })

  it('keeps a label and badge together and aligns wrapped rows independently', () => {
    const boxes = [square, { ...square, keepWithNext: true }, { ...square, height: 5, align: 'end' as const }]
    const result = layoutStack(boxes, {
      wrap: true, direction: 'row-reverse', width: 22, height: 40, gap: 2, lineGap: 4, alignContent: 'center',
    })
    expect(result.requiredHeight).toBe(24)
    expect(result.items.map(p => [p.index, p.line, p.x, p.y])).toEqual([
      [0, 0, 12, 8], [1, 1, 12, 22], [2, 1, 0, 27],
    ])
  })

  it('wraps columns at explicit breaks and respects the thickest child on each line', () => {
    const boxes = [square, { ...square, width: 14 }, { ...square, breakBefore: true }]
    const result = layoutStack(boxes, {
      direction: 'column', height: 50, width: 40, wrap: true, alignContent: 'space-between',
      align: 'end', justify: 'end', lineGap: 3,
    })
    expect(result.requiredWidth).toBe(27)
    expect(result.items.map(p => [p.x, p.y])).toEqual([[4, 30], [0, 40], [30, 40]])
  })

  it('handles an empty frame, a single child and near-exact fractional widths', () => {
    expect(layoutStack([], { width: 12, gap: 2 })).toMatchObject({ items: [], width: 12, height: 0, lineCount: 0 })
    for (const justify of ['space-around', 'space-evenly'] as const) {
      expect(layoutStack([square], { width: 20, justify }).items[0]!.x).toBe(5)
    }
    const fractional = [{ width: 0.1, height: 1 }, { width: 0.2, height: 1 }]
    expect(layoutStack(fractional, { width: 0.3, wrap: true }).lineCount).toBe(1)
    expect(layoutStack(fractional, { width: 0.29999, wrap: true }).lineCount).toBe(2)
  })

  it('reports overset for a pair that cannot wrap and exposes the dimensions in visible mode', () => {
    const kept = [{ ...square, keepWithNext: true }, square]
    expect(() => layoutStack(kept, { width: 15, wrap: true })).toThrow(/requires 20/)
    const over = layoutStack(kept, { width: 15, wrap: true, overflow: 'visible', justify: 'space-around' })
    expect(over.requiredWidth).toBe(20)
    expect(over.items.map(p => p.x)).toEqual([0, 10])
    expect(() => layoutStack(three, { width: 20, height: 18, wrap: true })).toThrow(/requires/)
  })

  it('rejects inconsistent break, baseline and dimension contracts', () => {
    expect(() => layoutStack([square], { align: 'baseline' })).toThrow(/baseline/)
    expect(() => layoutStack([{ ...square, baseline: 11 }], { align: 'baseline' })).toThrow(/baseline/)
    expect(() => layoutStack([{ ...square, baseline: 3 }], { direction: 'column', align: 'baseline' })).toThrow(/baseline/)
    expect(() => layoutStack([{ ...square, breakBefore: true }])).toThrow(/break/)
    expect(() => layoutStack([{ ...square, keepWithNext: true }, { ...square, breakBefore: true }], { wrap: true }))
      .toThrow(/break/)
    for (const value of [NaN, -1, Infinity]) {
      expect(() => layoutStack([{ ...square, height: value }])).toThrow(/item/)
      expect(() => layoutStack(three, { gap: value })).toThrow(/dimensions/)
    }
  })

  it('wraps before a sum overflows and rejects non-finite extents even with visible overflow', () => {
    const width = Number.MAX_VALUE
    const huge = [{ width, height: 1 }, { width, height: 1 }]
    expect(layoutStack(huge, { width, wrap: true }).lineCount).toBe(2)
    expect(() => layoutStack(huge)).toThrow(/extent/)
    expect(() => layoutStack(huge, { width, overflow: 'visible' })).toThrow(/extent/)
    expect(() => layoutStack(huge, { direction: 'column', height: 1, wrap: true })).toThrow(/extent/)
  })

  it('repaginates a grid after detail lines wrap and keeps the last line at the foot of the cell', () => {
    const master = { width: 21, height: 24, rows: 2, columns: 1 }
    const options = {
      master, measureHeight: (items: StackItem[], width: number) => layoutStack(items, { wrap: true, width, gap: 1 }).height,
    }
    expect(layoutGrid([[square], [square]], options)).toHaveLength(1)
    const pages = layoutGrid([three, [square]], options)
    expect(pages).toHaveLength(2)
    const doc = renderGrid(pages, {
      content: c => layoutStack(c.record, {
        wrap: true, width: c.width, height: c.height, gap: 1, alignContent: 'end',
      }).items.map(({ x, y, width, height }) => ({ type: 'rect', x, y, width, height })),
    })
    expect(doc.pages[0]!.children[0]).toMatchObject({ children: [{ y: 4 }, { y: 4 }, { y: 14 }] })
    expect(doc.pages[1]!.children[0]).toMatchObject({ children: [{ y: 2 }] })
  })
})
