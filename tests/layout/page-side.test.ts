import { describe, expect, it } from 'vitest'
import { layoutGrid, layoutFrames, renderFrames, type FrameItem } from '../../src/index.js'

const grid = { width: 100, height: 80, columns: 2, rows: 1 }
const master = { width: 100, height: 80, frames: [{ x: 0, y: 0, width: 40, height: 80 }] }
const measureHeight = () => 20
const modes = ['left', 'right', 'recto', 'verso'] as const

describe('Physical and logical page breaks', () => {
  for (const binding of ['left', 'right'] as const) {
    for (const startPageNumber of [1, 4]) {
      for (const target of modes) {
        it(`${binding} binding, start ${startPageNumber}, break on ${target}`, () => {
          const opts = { binding, startPageNumber, item: () => ({ breakBefore: target }) }
          const odd = target === 'recto' || (target === 'left' || target === 'right') && target !== binding
          const first = startPageNumber + Number(Boolean(startPageNumber % 2) !== odd)
          const records = [1, 2, 3]
          const frames = layoutFrames(records, { ...opts, master, measureHeight, columnFill: 'balance-all' })
          const layouts = [frames, ...(['auto', 'compact'] as const).map(pagination =>
            layoutGrid(records, { ...opts, master: grid, pagination }))]
          for (const pages of layouts) {
            expect(pages.flatMap(p => p.items.length ? [p.number] : [])).toEqual([first, first + 2, first + 4])
            for (const page of pages) {
              const expected = page.number % 2 ? binding === 'left' ? 'right' : 'left' : binding
              expect(page.side).toBe(expected)
            }
          }
        })
      }
    }
  }

  it('carries the incoming named master onto a blank and excludes it from penalties', () => {
    const visited: number[] = []
    const pages = layoutGrid([0, 1, 2], {
      pagination: 'compact', master: grid, namedMasters: { chapter: grid },
      item: i => i ? { masterName: 'chapter', breakBefore: i === 1 ? 'recto' : 'track' } : {},
      pagePenalty: p => { visited.push(p.number); return 0 },
    })
    expect(pages.map(p => p.items.map(c => c.record))).toEqual([[0], [], [1], [2]])
    expect(pages[1]!.masterName).toBe('chapter')
    expect(visited).not.toContain(2)
  })

  it('allows a soft keep to split when only the opposite side has room', () => {
    const left = { ...master, frames: [{ x: 0, y: 0, width: 50, height: 30 }] }
    const pages = layoutFrames([0, 1], {
      master, left, measureHeight, item: i => i ? {} : { breakBefore: 'verso', preferKeepWithNext: true },
    })
    expect(pages.map(p => p.items.map(c => c.record))).toEqual([[], [0], [1]])
    const visited: number[] = []
    renderFrames(pages, { background: p => { visited.push(p.number); return [] }, content: () => [] })
    expect(visited).toEqual([1, 2, 3])
    expect(() => layoutFrames([0, 1], {
      master, left, measureHeight, item: i => i ? {} : { breakBefore: 'verso', keepWithNext: true },
    })).toThrow(/requested page 2/)
  })

  it('tries all frames on the required side and includes the running heading', () => {
    const left = { ...master, frames: [
      { x: 0, y: 0, width: 40, height: 30 }, { x: 50, y: 0, width: 50, height: 45 },
    ] }
    for (const columnFill of ['auto', 'balance', 'balance-all'] as const) {
      const pages = layoutFrames<FrameItem>([{ repeatHeader: true }, {}, { breakBefore: 'left' }],
        { master, left, columnFill, measureHeight, item: t => t })
      expect(pages[1]!.items.map(t => [t.index, t.frame, !!t.repeated])).toEqual([[0, 1, true], [2, 1, false]])
    }
  })

  it('rejects a forced side inside an indivisible chain', () => {
    expect(() => layoutFrames<FrameItem>([{ keepWithNext: true }, { breakBefore: 'recto' }],
      { master, measureHeight, item: t => t })).toThrow(/Conflicting/)
    expect(() => layoutGrid([1, 2], { master: grid, item: i => i === 1 ? { keepWithNext: 'page' } : { breakBefore: 'verso' } })).toThrow(/Conflicting/)
  })
})
