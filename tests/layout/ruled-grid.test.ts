import { describe, expect, it } from 'vitest'
import { inferGridMaster, layoutGrid, type GridRule } from '../../src/index.js'

const page = { width: 120, height: 100 }
const span = (y: number): GridRule => ({ x: 10, y, width: 80 })

describe('Ruled grid masters', () => {
  it('joins broken rules, considers both outer boundaries and leaves the input untouched', () => {
    const rules = [90, 10, 50].flatMap(y => [
      { x: 30.001, width: 20, y: y - 0.001 }, { x: 10, width: 20, y: y + 0.001 },
      { x: 60, width: 40, y }, { x: 61, width: 1, y },
    ])
    const before = structuredClone(rules)
    const master = inferGridMaster(Object.freeze(rules), page, 0.01)
    expect(rules).toEqual(before)
    expect(master).toMatchObject({ rows: 2, columns: 2, margins: { left: 10, right: 20, top: 10, bottom: 10 } })
    expect(master.columnWeights).toBeUndefined()
    expect(master.rowWeights).toBeUndefined()
    expect(master.columnGap).toBeCloseTo(9.999, 8)
    const pages = layoutGrid([1, 2, 3, 4, 5], { master: { ...master, order: 'column' } })
    expect(pages.map(p => p.items.map(i => i.record))).toEqual([[1, 2, 3, 4], [5]])
    expect(pages[0]!.items[2]!.x).toBeCloseTo(59.9995, 6)
  })

  it('uses unequal tracks for variable row and column sizes', () => {
    const rules = [0, 10, 70, 100].flatMap(y => [
      { x: 30, width: 40, y }, { x: 0, width: 20, y }, { x: 80, width: 40, y },
    ])
    const master = inferGridMaster(rules, page, 0)
    expect(master.rowWeights).toEqual([10, 60, 30])
    expect(master.columnWeights).toEqual([20, 40, 40])
    const pages = layoutGrid(['one', 'two'], { master, item: () => ({ minWidth: 60 }), measureHeight: () => 70 })
    expect(pages.map(p => p.items[0]!.record)).toEqual(['one', 'two'])
    expect(pages[0]!.items[0]).toMatchObject({ width: 70, height: 70, columnSpan: 2, rowSpan: 2 })
  })

  it('keeps long runs whose cumulative displacement exceeds the threshold', () => {
    const rules = Array.from({ length: 11 }, (_, i) => span(i * 8 + Math.min(i, 10 - i) * 0.05))
    expect(inferGridMaster(rules, page, 0.1).rowWeights).toHaveLength(10)
    expect(inferGridMaster([span(0), span(100)], page, 0)).toMatchObject({ rows: 1, columns: 1, columnGap: 0 })
  })

  it('rejects missing and shifted segments and uneven gutters', () => {
    const one = [span(5), span(25)]
    expect(() => inferGridMaster([...one, { x: 100, y: 5, width: 5 }], page, 0)).toThrow(/Incomplete/)
    expect(() => inferGridMaster([span(5), { ...span(25), x: 11 }], page, 0.1)).toThrow(/Misaligned/)
    const uneven = [0, 10].flatMap(y => [0, 20, 50].map(x => ({ x, y, width: 10 })))
    expect(() => inferGridMaster(uneven, page, 0)).toThrow(/gutter/)
    expect(() => inferGridMaster([span(1), span(1.1)], page, 0.2)).toThrow(/distinct/)
    expect(() => inferGridMaster([], page, 0)).toThrow(/distinct/)
  })

  it('rejects invalid dimensions, coordinates and tolerances', () => {
    const rules = [span(0), span(80)]
    for (const v of [-1, NaN, Infinity]) {
      expect(() => inferGridMaster(rules, { ...page, height: v }, 0)).toThrow(RangeError)
      expect(() => inferGridMaster(rules, page, v)).toThrow(RangeError)
      for (const key of ['x', 'y', 'width']) {
        expect(() => inferGridMaster([...rules, { ...span(20), [key]: v }], page, 0)).toThrow(RangeError)
      }
    }
    expect(() => inferGridMaster([...rules, { ...span(50), width: 0 }], page, 0)).toThrow(RangeError)
    expect(() => inferGridMaster([...rules, { ...span(50), x: 50 }], page, 0)).toThrow(RangeError)
    expect(() => inferGridMaster([...rules, span(101)], page, 0)).toThrow(RangeError)
  })
})
