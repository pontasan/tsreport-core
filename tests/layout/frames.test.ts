import { describe, expect, it } from 'vitest'
import { layoutFrames, renderFrames, type FrameMaster, type FrameOptions } from '../../src/layout/frames.js'

const master: FrameMaster = {
  width: 90,
  height: 52,
  frames: [
    { x: 64, y: 8, width: 20, height: 40, gap: 2 },
    { x: 3, y: 2, width: 55, height: 48 },
  ],
}
const options: FrameOptions<number> = { master, measureHeight: (n) => n }

describe('flow across linked frames', () => {
  it('places boxes in reading order at intrinsic height and skips an empty input', () => {
    expect(layoutFrames([], options)).toEqual([])
    const pages = layoutFrames([12.345, 25.655, 48, 5], options)
    expect(pages.map((p) => p.items.map((t) => [t.frame, t.x, t.y, t.height]))).toEqual([
      [
        [0, 64, 8, 12.345],
        [0, 64, 22.345, 25.655],
        [1, 3, 2, 48],
      ],
      [[0, 64, 8, 5]],
    ])
  })

  it('remeasures intact chains in wider frames', () => {
    const widths: number[] = []
    const [page] = layoutFrames([7, 32, 96], {
      master,
      item: (_, i) => ({ keepWithNext: i === 1 }),
      measureHeight(n, width) {
        widths.push(width)
        return Math.ceil(n / width) * 9
      },
    })
    expect(widths).toEqual([20, 20, 20, 55, 55])
    expect(page!.items.map((b) => [b.index, b.frame, b.y, b.height])).toEqual([
      [0, 0, 8, 9],
      [1, 1, 2, 9],
      [2, 1, 11, 18],
    ])
  })

  it('remeasures the header with its next item and resets before an explicit end', () => {
    const pages = layoutFrames([5, 33, 20, 19, 23], {
      master,
      measureHeight: (n, width, i) => (i === 0 && width === 55 ? 9 : n),
      item: (_, i) => (i === 0 ? { repeatHeader: true } : i === 4 ? { repeatHeader: false } : {}),
    })
    expect(pages.map((p) => p.items.map((b) => [b.index, b.y, b.repeated === true]))).toEqual([
      [
        [0, 8, false],
        [1, 15, false],
        [0, 2, true],
        [2, 11, false],
        [3, 31, false],
      ],
      [[4, 8, false]],
    ])
  })

  it('handles explicit frame and page breaks with facing masters', () => {
    const pages = layoutFrames([20, 20, 20, 20], {
      ...options,
      startPageNumber: 10,
      binding: 'right',
      first: { ...master, width: 101 },
      left: { ...master, width: 111 },
      item: (_, i) => ({ breakBefore: i === 1 ? 'frame' : 'page' }),
    })
    expect(pages.map((p) => [p.number, p.side, p.master.width, p.items.map((t) => t.y)])).toEqual([
      [10, 'right', 101, [8, 2]],
      [11, 'left', 111, [8]],
      [12, 'right', 90, [8]],
    ])
  })

  it('moves the heading with its first row', () => {
    const [page] = layoutFrames([24, 10, 7], {
      ...options,
      item: (_, i) => (i === 1 ? { repeatHeader: true } : {}),
    })
    expect(page!.items.map((p) => p.frame)).toEqual([0, 1, 1])
    expect(page!.items[1]!.repeated).toBeUndefined()
  })

  it('looks across a narrow opener and verso, but rejects a run that fits neither side', () => {
    const small = { ...master, frames: [master.frames[0]!] }
    expect(layoutFrames([45], { ...options, first: small, left: small }).map((p) => p.items.length)).toEqual([
      0, 0, 1,
    ])
    expect(() => layoutFrames([49], options)).toThrow(/record 0/)
    expect(() => layoutFrames([31, 18], { ...options, item: () => ({ keepWithNext: true }) })).toThrow(
      /record 0/,
    )
  })

  it('rejects invalid heights, bounds, contradictory breaks and dangling headings', () => {
    expect(() => layoutFrames([NaN], options)).toThrow(/height/)
    expect(() => layoutFrames([-1], options)).toThrow(/height/)
    expect(() => layoutFrames([1], { ...options, startPageNumber: 0 })).toThrow(/page number/)
    expect(() => layoutFrames([1], { ...options, master: { ...master, frames: [] } })).toThrow(/master/)
    expect(() => layoutFrames([1], { ...options, master: { ...master, width: 80 } })).toThrow(/frame 0/)
    expect(() => layoutFrames([1], { ...options, item: () => ({ repeatHeader: true }) })).toThrow(/Heading/)
    expect(() =>
      layoutFrames([1, 2], { ...options, item: () => ({ keepWithNext: true, breakBefore: 'frame' }) }),
    ).toThrow(/Conflicting/)
  })

  it('renders committed placements in local coordinates with final page totals', () => {
    const pages = layoutFrames([32, 26, 29], options)
    const order: string[] = []
    const images = {}
    const doc = renderFrames(pages, {
      images,
      clip: true,
      background: (p, total) => {
        order.push('start' + p.number + '/' + total)
        return []
      },
      content: ({ record, width, height }) => {
        order.push('item' + record)
        return [{ type: 'rect', x: 0, y: 0, width, height, fill: '#112233' }]
      },
      foreground: (p) => {
        order.push('end' + p.number)
        return []
      },
    })
    expect(doc.images).toBe(images)
    expect(order).toEqual(['start1/2', 'item32', 'item26', 'end1', 'start2/2', 'item29', 'end2'])
    expect(doc.pages[0]!.children[1]).toMatchObject({
      type: 'group',
      x: 3,
      y: 2,
      clip: true,
      width: 55,
      height: 26,
    })
  })

  it('preserves order and bounds across input length changes', () => {
    for (let n = 2; n <= 90; n++) {
      const values = Array.from({ length: n }, (_, i) => (i % 9 === 0 ? 4 : 1 + ((i * 13) % 29)))
      const pages = layoutFrames(values, {
        ...options,
        item: (_, i) => (i % 9 === 0 && i + 1 < n ? { repeatHeader: true } : {}),
      })
      expect(pages.flatMap((p) => p.items.filter((b) => !b.repeated).map((b) => b.index))).toEqual(
        values.map((_, i) => i),
      )
      for (const page of pages) {
        const end = master.frames.map((f) => f.y)
        for (const b of page.items) {
          const f = master.frames[b.frame]!
          expect(b.y).toBeGreaterThanOrEqual(end[b.frame]!)
          expect(b.y + b.height).toBeLessThanOrEqual(f.y + f.height)
          end[b.frame] = b.y + b.height + (f.gap ?? 0)
        }
      }
    }
  })
})

describe('minimum-depth column balancing', () => {
  const even: FrameMaster = {
    width: 80,
    height: 40,
    frames: [
      { x: 0, y: 0, width: 40, height: 40 },
      { x: 40, y: 0, width: 40, height: 40 },
    ],
  }
  it('respects manual page boundaries and balances the last page or every page', () => {
    function run(columnFill: FrameOptions<number>['columnFill']) {
      return layoutFrames([10, 10, 10, 10, 10, 10, 10], {
        master: even,
        measureHeight: (x) => x,
        columnFill,
        item: (_, i) => (i === 4 ? { breakBefore: 'page' } : {}),
      }).map((p) => p.items.map((t) => t.frame))
    }
    expect(run('auto')).toEqual([
      [0, 0, 0, 0],
      [0, 0, 0],
    ])
    expect(run('balance')).toEqual([
      [0, 0, 0, 0],
      [0, 0, 1],
    ])
    expect(run('balance-all')).toEqual([
      [0, 0, 1, 1],
      [0, 0, 1],
    ])
  })

  it('charges repeated headings, respects keep chains and does not call item twice', () => {
    let calls = 0
    const [p] = layoutFrames([4, 10, 10, 10, 10, 8], {
      master: even,
      measureHeight: (h) => h,
      columnFill: 'balance',
      item: (_, i) => {
        calls++
        if (i === 0) return { repeatHeader: true }
        if (i === 2) return { keepWithNext: true }
        if (i === 5) return { repeatHeader: false }
        return {}
      },
    })
    expect(calls).toBe(6)
    expect(p!.items.map((b) => [b.index, b.frame, b.y])).toEqual([
      [0, 0, 0],
      [1, 0, 4],
      [2, 0, 14],
      [3, 0, 24],
      [0, 1, 0],
      [4, 1, 4],
      [5, 1, 14],
    ])
    expect(p!.items[4]!.repeated).toBe(true)
  })

  it('carries a continuing heading across pages and cancels repetition before a new section', () => {
    const pages = layoutFrames([4, 33, 30, 18, 16, 15], {
      master: even,
      measureHeight: (h) => h,
      columnFill: 'balance-all',
      item: (_, i) => (i === 0 ? { repeatHeader: true } : i === 4 ? { repeatHeader: false } : {}),
    })
    expect(pages.length).toBe(2)
    expect(pages[1]!.items.map((b) => [b.index, b.frame])).toEqual([
      [0, 0],
      [3, 0],
      [4, 1],
      [5, 1],
    ])
    expect(pages[1]!.items[0]!.repeated).toBe(true)
  })

  it('can skip a narrow frame and remeasure across a fractional gap', () => {
    const [p] = layoutFrames([30, 25], {
      master,
      measureHeight: (h, w) => (w === 20 ? h : h / 2),
      columnFill: 'balance',
    })
    expect(p!.items.map((b) => [b.frame, b.height, b.y])).toEqual([
      [1, 15, 2],
      [1, 12.5, 17],
    ])
    const [small] = layoutFrames([0.1, 0.2, 0.1, 0.1], {
      master: { ...even, frames: even.frames.map((f) => ({ ...f, gap: 0.1, height: 0.4 })) },
      columnFill: 'balance',
      measureHeight: (h) => h,
    })
    expect(small!.items.map((b) => b.frame)).toEqual([0, 0, 1, 1])
  })

  it('preserves mandatory frame breaks and empty pages', () => {
    const first = { ...even, frames: even.frames.map((f) => ({ ...f, height: 4 })) }
    const pages = layoutFrames([5, 5, 5, 5], {
      master: even,
      first,
      measureHeight: (x) => x,
      columnFill: 'balance-all',
      item: (_, i) => (i === 1 ? { breakBefore: 'frame' } : {}),
    })
    expect(pages.map((p) => p.items.map((b) => b.frame))).toEqual([[], [0, 1, 1, 1]])
  })

  it('matches exhaustive legal partitions with unequal widths, capacities, gaps and repeated headers', () => {
    const frames = [
      { x: 0, y: 5, width: 12, height: 57, gap: 2 },
      { x: 12, y: 9, width: 28, height: 49, gap: 3 },
      { x: 40, y: 1, width: 20, height: 63, gap: 1 },
    ]
    const page = { width: 60, height: 70, frames }
    for (let test = 0; test < 256; test++) {
      const input = Array.from({ length: 7 }, (_, i) => 1 + ((i * 73 + test * 19 + (test >> i)) % 43))
      const repeat = !!(test & 1),
        link = !!(test & 2),
        forced = !!(test & 4),
        reset = !!(test & 8)
      const size = (v: number, w: number) => Math.ceil(v / w) * 4
      let low = Infinity
      for (let i = 0; i <= 7; i++)
        for (let j = i; j <= 7; j++) {
          const breaks = [i, j]
          if (
            (repeat && breaks.includes(1)) ||
            (link && breaks.includes(3)) ||
            (forced && !breaks.includes(4))
          )
            continue
          let max = 0
          const slices = [input.slice(0, i), input.slice(i, j), input.slice(j)]
          for (const [k, rows] of slices.entries()) {
            if (!rows.length) continue
            const index = k === 0 ? 0 : k === 1 ? i : j
            if (repeat && index > 0 && (!reset || index < 5)) rows.unshift(input[0]!)
            const f = frames[k]!
            const total = rows.reduce((h, v) => h + size(v, f.width), 0) + f.gap * (rows.length - 1)
            max = total <= f.height ? Math.max(max, total) : Infinity
          }
          low = Math.min(low, max)
        }
      const pages = layoutFrames(input, {
        master: page,
        measureHeight: size,
        columnFill: 'balance-all',
        item: (_, i) =>
          i === 0 && repeat
            ? { repeatHeader: true }
            : i === 2 && link
              ? { keepWithNext: true }
              : i === 4 && forced
                ? { breakBefore: 'frame' }
                : i === 5 && reset
                  ? { repeatHeader: false }
                  : {},
      })
      expect(pages.length).toBe(1)
      const placed = pages[0]!.items
      expect(placed.filter((b) => !b.repeated).map((b) => b.index)).toEqual([0, 1, 2, 3, 4, 5, 6])
      expect(Math.max(...placed.map((b) => b.y + b.height - frames[b.frame]!.y))).toBe(low)
    }
  })
})

it('discards an infeasible prefix at the narrower width without losing later records', () => {
  const [p] = layoutFrames([0, 1, 2, 3], {
    master: {
      width: 90,
      height: 50,
      frames: [
        { x: 0, y: 0, width: 50, height: 30 },
        { x: 55, y: 0, width: 30, height: 30 },
      ],
    },
    measureHeight: (id, w) => (w === 30 && id < 2 ? Number.MAX_VALUE : 10),
    columnFill: 'balance',
  })
  expect(p!.items.map((t) => t.frame)).toEqual([0, 0, 1, 1])
})

describe('preferred frame links', () => {
  it('keeps a group across a width change and retains its links during balancing', () => {
    const link = Object.freeze({ preferKeepWithNext: true })
    for (const columnFill of ['auto', 'balance-all'] as const) {
      const pages = layoutFrames([18, 20, 20, 5], {
        master, columnFill,
        item: (_, i) => i === 1 ? link : {},
        measureHeight: (n, width) => width > 30 ? n : n + 1,
      })
      expect(pages.map(p => p.items.map(t => t.frame))).toEqual([[0, 1, 1, 1]])
    }
  })

  it('releases an oversized group in place, preserving hard links and evaluating each item once', () => {
    const calls: number[] = []
    const pages = layoutFrames([10, 18, 14, 14, 18, 10], {
      ...options,
      item: (_, i) => {
        calls.push(i)
        return { keepWithNext: i === 2, preferKeepWithNext: i > 0 && i < 5 }
      },
    })
    expect(calls).toEqual([0, 1, 2, 3, 4, 5])
    expect(pages.map(p => p.items.map(t => t.frame))).toEqual([[0, 0, 1, 1, 1], [0]])
  })

  it('respects a forced break after an oversized preferred group', () => {
    const pages = layoutFrames([20, 25, 20, 10, 12], {
      ...options, item: (_, i) => ({ preferKeepWithNext: true, breakBefore: i === 3 ? 'page' : undefined }),
    })
    expect(pages.map(p => p.items.map(t => t.index))).toEqual([[0, 1, 2], [3, 4]])
  })

  it('accounts for repeated headings and gaps before accepting a group', () => {
    const pages = layoutFrames([8, 10, 14, 20, 8], {
      ...options,
      item: (_, i) => ({ repeatHeader: i === 0 ? true : undefined, preferKeepWithNext: i === 2 || i === 3 }),
    })
    expect(pages[0]!.items.map(t => [t.index, t.frame])).toEqual([[0, 0], [1, 0], [2, 0], [0, 1], [3, 1], [4, 1]])
  })

  it('tests both following page sides and uses the first page only once', () => {
    const short = { ...master, frames: [master.frames[0]!] }
    const pages = layoutFrames([24, 22], {
      ...options, first: short, left: short, item: () => ({ preferKeepWithNext: true }),
    })
    expect(pages.map(p => p.items.length)).toEqual([0, 0, 2])
  })
})
