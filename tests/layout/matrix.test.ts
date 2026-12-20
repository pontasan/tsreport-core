import { describe, expect, it } from 'vitest'
import { layoutMatrix, renderMatrix, type MatrixOptions } from '../../src/layout/matrix.js'

const base: MatrixOptions<string, string, string> = {
  master: { width: 40, height: 30, left: 6, right: 4, top: 2, bottom: 3, stubWidth: 10, headingHeight: 5 },
  rows: ['a', 'b', 'c'], columns: ['x', 'y', 'z'],
  rowKey: r => r[0]!, columnKey: r => r[1]!,
  rowHeight: 10, columnWidth: 10,
}

describe('keyed matrix pagination', () => {
  it('places unordered input, preserving empty cells and multiple records per intersection', () => {
    const rows = ['cz', 'by', 'ax1', 'ax2']
    const pages = layoutMatrix(rows, base)
    expect(pages.map(p => [p.number, p.rowBand, p.columnBand])).toEqual([[1,0,0],[2,0,1],[3,1,0],[4,1,1]])
    expect(pages[0]!.items.map(t => [t.row, t.column, t.x, t.y, t.entries.map(e => e.index)])).toEqual([
      ['a','x',16,7,[2,3]], ['a','y',26,7,[]], ['b','x',16,17,[]], ['b','y',26,17,[1]],
    ])
    expect(pages[3]!.items[0]!.entries[0]!.record).toBe('cz')
    expect(pages.flatMap(p => p.items)).toHaveLength(9)
    expect(layoutMatrix([], base)).toHaveLength(4)
    expect(layoutMatrix([], { ...base, columns: [] })).toEqual([])
    expect(layoutMatrix([], { ...base, rows: [] })).toEqual([])
  })

  it('measures a whole row before splitting columns and reflows both halves on insertion', () => {
    const seen: string[] = []
    const options: typeof base = { ...base,
      columnWidth: key => key === 'z' ? 16 : 9,
      rowHeight(key, cells) {
        seen.push(key)
        expect(cells.map(c => c.width)).toEqual([9,9,16])
        return Math.max(10, ...cells.map(c => c.entries.length * 8))
      },
    }
    const pages = layoutMatrix(['az','az'], options)
    expect(seen).toEqual(base.rows)
    expect(pages.map(p => p.rows.map(r => r.size))).toEqual([[16],[16],[10,10],[10,10]])
    expect(pages[2]!.rows[0]!.key).toBe('b')
  })

  it('keeps selected row and column runs and mirrors physical margins independently of reading order', () => {
    const pages = layoutMatrix(['ax','cy'], { ...base, startPageNumber: 2, mirrorMargins: true,
      direction: 'rtl', pageOrder: 'down', keepColumnWithNext: c => c === 'y', keepRowWithNext: r => r === 'b' })
    expect(pages.map(p => [p.rowBand,p.columnBand,p.stubX,p.items.length])).toEqual([
      [0,0,24,1],[1,0,26,2],[0,1,24,2],[1,1,26,4],
    ])
    expect(pages[2]!.columns.map(c => [c.key,c.start,c.index])).toEqual([['y',14,1],['z',4,2]])
    expect(pages[3]!.rows.map(r => [r.key,r.start,r.index])).toEqual([['b',7,1],['c',17,2]])
  })

  it('omits gutters at both breaks and includes internal gaps in kept runs', () => {
    const options: typeof base = { ...base, rowHeight: 9, columnWidth: 8, rowGap: 2, columnGap: 4,
      keepRowWithNext: r => r === 'b', keepColumnWithNext: c => c === 'y' }
    const pages = layoutMatrix(['cz'], options)
    expect(pages.map(p => p.items.length)).toEqual([1, 2, 2, 4])
    expect(pages[3]!.items.map(c => [c.x,c.y,c.width,c.height])).toEqual([
      [16,7,8,9],[28,7,8,9],[16,18,8,9],[28,18,8,9],
    ])
    expect(() => layoutMatrix([], { ...options, rowGap: 2.01 })).toThrow(/row group/)
    expect(() => layoutMatrix([], { ...options, columnGap: 4.01 })).toThrow(/column group/)
  })

  it('packs variable tracks toward the left with gaps and mirrored margins', () => {
    const pages = layoutMatrix(['az'], { ...base, columnWidth: c => c === 'x' ? 7 : 10,
      columnGap: 3, rowGap: 1, direction: 'rtl', mirrorMargins: true })
    expect(pages).toHaveLength(6)
    expect(pages[0]!.columns.map(c => c.start)).toEqual([19,6])
    expect(pages[1]!.columns[0]!.start).toBe(14)
    expect(pages.every(p => p.rows.length === 1 && p.rows[0]!.start === 7)).toBe(true)
  })

  it('distributes spare space within each band and includes expanded gaps in its headers', () => {
    const master = { width: 65, height: 45, top: 2, headingHeight: 3, left: 7, right: 3, stubWidth: 5 }
    const opts: typeof base = { ...base, master, columns: ['x','y','z','w'],
      columnWidth: c => c === 'w' ? 29 : 10, columnGap: 4, rowGap: 2,
      columnHeaders: [{ group: () => 'all' }], rowHeaders: [{ group: () => 'rows' }],
      columnPacking: 'space-between', rowPacking: 'space-evenly', mirrorMargins: true, direction: 'rtl' }
    const pages = layoutMatrix(['ay','bw'], opts)
    expect(pages[0]!.columns.map(c => c.start)).toEqual([47,27,7])
    expect(pages[0]!.rows.map(r => r.start)).toEqual([6.5,20,33.5])
    expect(pages[0]!.columnHeaders[0]).toMatchObject({start:7, size:50, continuesAfter:true})
    expect(pages[0]!.rowHeaders[0]).toMatchObject({start:6.5, size:37})
    expect(pages[1]!.columnHeaders[0]).toMatchObject({start:24, size:29, continuesBefore:true})
    expect(pages[1]!.items[1]).toMatchObject({x:24,y:20,width:29,height:10})
    for (const mode of ['center','space-evenly','space-around'] as const) {
      const last = layoutMatrix([], { ...opts, columnPacking: mode })[1]!
      expect(last.columns[0]!.start).toBe(13.5)
    }
    const bottom = layoutMatrix([], { ...opts, rowPacking: 'end' })
    expect(bottom[0]!.rows.map(r=>r.start)).toEqual([11,23,35])
  })

  it('keeps a decimal exact fit and rejects genuine overflow', () => {
    const opts: typeof base = { ...base, rows:['a'], columns:['x','y'], columnWidth:c=>c==='x'?.1:.2,
      master:{width:.3,height:10}, columnPacking:'space-around' }
    expect(layoutMatrix([],opts)).toHaveLength(1)
    expect(layoutMatrix([], {...opts,keepColumnWithNext:()=>true})).toHaveLength(1)
    expect(layoutMatrix([], {...opts,master:{width:.3-1e-12,height:10}})).toHaveLength(2)
    const large = {...opts,master:{width:1e308,height:10},columnWidth:1e308}
    expect(layoutMatrix([],large)).toHaveLength(2)
    expect(()=>layoutMatrix([], {...large,keepColumnWithNext:()=>true})).toThrow(/group/)
  })

  it('starts new bands before sections without splitting keeps or creating empty bands', () => {
    const calls: [string, number, number][] = []
    const pages = layoutMatrix([], { ...base, columns: ['x','y','z','w','v','u'],
      columnHeaders: [{ group: c => 'yz'.includes(c) ? 'pair' : c, keepTogether: true }],
      breakBeforeColumn(c, i, band) { calls.push([c,i,band]); return band === 1 },
      breakBeforeRow: r => r === 'b', direction: 'rtl', pageOrder: 'down' })
    expect(calls).toEqual([['v',4,2]])
    expect(pages.map(p => p.columns.map(c => c.key).join(''))).toEqual(['x','x','yz','yz','wv','wv','u','u'])
    expect(pages.slice(0,2).map(p => p.rows.map(r => r.key))).toEqual([['a'],['b','c']])
    const wide = layoutMatrix([], { ...base, master: {width: 36, height: 30}, columnGap: 3,
      keepColumnWithNext: c => c === 'y', breakBeforeColumn: (_,i,band) => i === 1 && !band })
    expect(wide.map(p => p.columns.map(c => c.start))).toEqual([[0],[0,13]])
    expect(layoutMatrix([], { ...base, breakBeforeColumn: () => true, breakBeforeRow: () => true })).toHaveLength(9)
  })

  it('fragments nested headers by band and breaks repeated children at parent boundaries', () => {
    const seen: number[] = []
    const pages = layoutMatrix([], { ...base, columns: ['a','b','c','d','e'], columnWidth: 9, columnGap: 2,
      direction: 'rtl', mirrorMargins: true,
      columnHeaders: [{ group: (_, i) => { seen.push(i); return i < 3 ? 'I' : 'II' } }, { group: () => 0 }],
      rowHeaders: [{ group: () => NaN }],
    })
    expect(seen).toEqual([0,1,2,3,4])
    expect(pages[0]!.columnHeaders.map(h => [h.level,h.key,h.start,h.size,h.continuesBefore,h.continuesAfter])).toEqual([
      [0,'I',6,20,false,true],[1,0,6,20,false,true],
    ])
    expect(pages[1]!.columnHeaders.map(h => [h.key,h.start,h.size,h.continuesBefore,h.continuesAfter])).toEqual([
      ['I',15,9,true,false],['II',4,9,false,true],[0,15,9,true,false],[0,4,9,false,true],
    ])
    expect(pages[2]!.columnHeaders[0]!.tracks.map(t => t.key)).toEqual(['e'])
    expect(pages[3]!.rowHeaders[0]).toMatchObject({ level:0, start:7, size:10, continuesBefore:true, continuesAfter:false })
    expect(pages[5]!.rowHeaders[0]!.tracks[0]).toBe(pages[5]!.rows[0])
  })

  it('combines kept groups with explicit keeps, without joining equal children under different parents', () => {
    const options = { ...base, rowHeaders: [{ group: (r:string) => r === 'a' }, { group: () => 1, keepTogether: true }],
      columnHeaders: [{ group: (c:string) => c === 'x', keepTogether:true }] }
    const pages = layoutMatrix(['az'], options)
    expect(pages.map(p => p.items.length)).toEqual([1,2,2,4])
    expect(pages[3]!.rowHeaders.map(h => h.tracks.map(t => t.key))).toEqual([['b','c'],['b','c']])
    expect(() => layoutMatrix([], { ...options, keepRowWithNext: r => r === 'a' })).toThrow(/row group/)
    expect(() => layoutMatrix([], { ...options, keepColumnWithNext: c => c === 'x' })).toThrow(/column group/)
    expect(layoutMatrix([], base)[0]!.columnHeaders).toEqual([])
  })

  it('reclaims independent strips and exposes effective masters in either reading order', () => {
    const options = { ...base, rows: [...'abcde'], columns: [...'vwxyz'], rowHeight: 8.25,
      repeatStub: false, repeatHeading: false, rowHeaders: [{ group: () => 1 }], columnHeaders: [{ group: () => 1 }] }
    for (const pageOrder of ['across','down'] as const) {
      const pages = layoutMatrix(['ez'], { ...options, pageOrder, direction: 'rtl', mirrorMargins: true })
      expect(pages).toHaveLength(4)
      for (const [i,p] of pages.entries()) {
        const row = pageOrder === 'across' ? Math.floor(i / 2) : i % 2
        const col = pageOrder === 'across' ? i % 2 : Math.floor(i / 2)
        const edge = i % 2 ? 4 : 6
        expect([p.rowBand,p.columnBand]).toEqual([row,col])
        expect([p.rowHeaders.length,p.columnHeaders.length]).toEqual([1-col,1-row])
        expect(p.master).toMatchObject({ stubWidth: col ? 0 : 10, headingHeight: row ? 0 : 5 })
        expect(p.rows.map(r => r.start)).toEqual(row ? [2,10.25,18.5] : [7,15.25])
        expect(p.columns.map(c => c.start-edge)).toEqual(col ? [20,10,0] : [10,0])
        expect(p.stubX).toBe(edge + (col ? 30 : 20))
      }
      expect(pages[3]!.items.at(-1)!.entries[0]!.record).toBe('ez')
      expect(pages.flatMap(p => p.items)).toHaveLength(25)
    }
    expect(base.master).toMatchObject({ stubWidth: 10, headingHeight: 5 })
  })

  it('moves a wide kept group to a continuation but never creates an empty first band', () => {
    const options = { ...base, columnWidth: 12, repeatStub: false, columnGap: 2,
      keepColumnWithNext: (k: string) => k === 'y', columnPacking: 'end' as const }
    const pages = layoutMatrix([], options)
    expect(pages.map(p => p.columns.map(c => c.start))).toEqual([[24],[10,24],[24],[10,24]])
    expect(() => layoutMatrix([], { ...options, repeatStub: true })).toThrow(/group does not fit/)
    expect(() => layoutMatrix([], { ...options, columns: ['y','z'] })).toThrow(/group does not fit at 0/)
    expect(() => layoutMatrix([], { ...options, columnGap: 6.01 })).toThrow(/group does not fit at 1/)
    const many = layoutMatrix([], { ...base, repeatStub: false, columns: [...'abcdefgh'],
      breakBeforeColumn: k => k === 'b' })
    expect(many.filter(p => !p.rowBand).map(p => p.columns.length)).toEqual([1,3,3,1])
  })

  it('renders page-local header and stub tracks and clips cell-local content', () => {
    const pages = layoutMatrix(['az'], base)
    const doc = renderMatrix(pages, {
      clip: true,
      background: p => p.columns.map(c => ({ type:'rect', x:c.start, y:p.headingY, width:c.size, height:5 })),
      foreground: p => p.rows.map(r => ({ type:'rect', x:p.stubX, y:r.start, width:10, height:r.size })),
      content: c => c.entries.map(() => ({ type:'rect', x:0, y:0, width:c.width, height:c.height })),
    })
    expect(doc.pages[1]!.children).toMatchObject([
      { x:16, y:2 }, { x:16, y:7, clip:true, children:[{ x:0, y:0 }] },
      { x:16, y:17, children:[] }, { x:6, y:7 }, { x:6, y:17 },
    ])
  })

  it('rejects ambiguous or missing keys, invalid measurements, overflow and impossible keeps', () => {
    for (const change of [
      { columns:['x','x'] }, { rows:['a','a'] }, { rows:[] }, { columns:[] },
      { columnGap:Infinity }, { rowGap:NaN }, { columnGap:-1 }, { rowGap:-1 }, { columnWidth:Infinity }, { rowHeight:NaN }, { rowHeight:0 }, { columnWidth:21 },
      { master:{ width:1, height:1, top:-1 } }, { master:{ width:1, height:1, stubWidth:1 } },
      { keepRowWithNext:()=>true }, { keepColumnWithNext:()=>true },
      { startPageNumber:0 }, { startPageNumber:Number.MAX_SAFE_INTEGER },
    ]) expect(() => layoutMatrix(['ax'], { ...base, ...change })).toThrow()
    expect(() => layoutMatrix(['qx'], base)).toThrow(/record 0/)
    expect(() => layoutMatrix(['aq'], base)).toThrow(/record 0/)
  })
})

describe('matrix axes derived from records', () => {
  it('discovers rows, sorts columns, preserves duplicates and resolves selectors once', () => {
    const records = ['cz1', 'bx', 'cz2', 'ca', 'bz']
    const row: number[] = [], col: number[] = []
    const pages = layoutMatrix(records, {
      ...base, rows: 'auto', columns: (a, b) => a.localeCompare(b),
      rowKey: (v, i) => { row.push(i); return v[0]! },
      columnKey: (v, i) => { col.push(i); return v[1]! },
    })
    expect(row).toEqual([0, 1, 2, 3, 4])
    expect(col).toEqual(row)
    expect(pages.map(p => p.rows.map(r => r.key))).toEqual([['c','b'],['c','b']])
    expect(pages.map(p => p.columns.map(c => c.key))).toEqual([['a','x'],['z']])
    expect(pages.flatMap(p => p.items.map(t => t.entries.map(e => e.index)))).toEqual([[3],[],[],[1],[0,2],[4]])
  })

  it('retains sorted grouping, stable ties and track indices on continuation pages', () => {
    const pages = layoutMatrix(['bz','ax','cy','dz'], {
      ...base, rows: (a,b) => Number(b > 'b') - Number(a > 'b'), columns: ['z','y','x'],
      rowHeaders: [{ group: k => k > 'b', keepTogether: true }],
    })
    expect(pages.map(p => p.rowHeaders[0]!.key)).toEqual([true,true,false,false])
    expect(pages[2]!.rows.map(t => [t.key,t.index])).toEqual([['b',2],['a',3]])
    expect(() => layoutMatrix(['az'], { ...base, columns:'auto', rows:['b'] })).toThrow(/Unknown matrix key/)
    expect(layoutMatrix([], { ...base, columns:'auto' })).toEqual([])
  })

  it('uses Map equality, including undefined, NaN and shared object keys', () => {
    const shared = {}
    const keys = [NaN,undefined,NaN,shared,shared,{}]
    const result = layoutMatrix(keys, {
      master: { width: 100, height: 100 }, rowHeight: 1, columnWidth: 1,
      rowKey: key => key, columnKey: () => NaN, columns: 'auto',
      rows: (a,b) => Number(a !== undefined) - Number(b !== undefined),
    })
    expect(result[0]!.rows[0]!.key).toBeUndefined()
    expect(result[0]!.items.map(t => t.entries.length)).toEqual([1,2,2,1])
    expect(() => layoutMatrix(['az','bx'],{ ...base, columns: () => NaN })).toThrow(/key comparison/)
  })
})

describe('stretching matrix bands', () => {
  it('grows unequal columns equally before measuring wrapped content across continuations', () => {
    const seen: number[][] = []
    const pages = layoutMatrix(['ax','az'], {
      ...base, repeatStub: false, columnGap: 2, columnPacking: 'stretch',
      columnWidth: c => c === 'x' ? 6 : 8,
      rowHeight(_, cells) {
        seen.push(cells.map(c => c.width))
        return cells[2]!.width >= 25 ? 6 : 12
      },
      columnHeaders: [{ group: () => 'shared' }],
    })
    expect(seen).toEqual([[8,10,30],[8,10,30],[8,10,30]])
    expect(pages.map(p => p.items.map(t => t.width))).toEqual([[8,10,8,10,8,10],[30,30,30]])
    expect(pages.map(p => p.columnHeaders[0]!.size)).toEqual([20,30])
    expect(pages[1]!.items[0]!.entries[0]!.record).toBe('az')
  })

  for (const direction of ['ltr', 'rtl'] as const) for (const pageOrder of ['across', 'down'] as const) {
    it('honors gaps, breaks, keeps, margins and headings with ' + direction + ' ' + pageOrder, () => {
      const opts: typeof base = {
        ...base, direction, pageOrder, rowGap: 2, columnGap: 2, mirrorMargins: true,
        repeatHeading: false, repeatStub: false, columnWidth: 5, rowHeight: 6,
        keepRowWithNext: r => r === 'b', breakBeforeColumn: c => c === 'y',
        columnHeaders: [{group: () => 'all'}], rowHeaders: [{group: () => 'all'}],
      }
      const fixed = layoutMatrix([], opts)
      const pages = layoutMatrix([], {...opts, rowPacking: 'stretch', columnPacking: 'stretch'})
      expect(pages).toHaveLength(4)
      for (const [i,p] of pages.entries()) {
        expect(p.items.map(c => [c.row,c.column])).toEqual(fixed[i]!.items.map(c => [c.row,c.column]))
        const edge = p.number % 2 ? 6 : 4
        const offset = p.columnBand || direction === 'rtl' ? edge : edge + 10
        expect(p.rows.map(r => [r.start,r.size])).toEqual(p.rowBand ? [[2,11.5],[15.5,11.5]] : [[7,20]])
        expect(p.columns.map(c => c.size)).toEqual(p.columnBand ? [14,14] : [20])
        expect(p.columns.map(c => c.start)).toEqual(!p.columnBand ? [offset] :
          direction === 'rtl' ? [edge+16,edge] : [edge,edge+16])
        expect(p.rowHeaders.map(r => r.size)).toEqual(p.columnBand ? [] : [p.rowBand ? 25 : 20])
        expect(p.columnHeaders.map(c => c.size)).toEqual(p.rowBand ? [] : [p.columnBand ? 30 : 20])
      }
    })
  }

  it('retains exact fits and rejects oversize tracks and keep chains without shrinking', () => {
    const options: typeof base = {...base, columnPacking: 'stretch', rowPacking: 'stretch'}
    const [p] = layoutMatrix([], options)
    expect(p!.items.map(c => [c.width,c.height])).toEqual(Array(4).fill([10,10]))
    expect(() => layoutMatrix([], {...options, columnWidth: 21})).toThrow(/column group/)
    expect(() => layoutMatrix([], {...options, keepRowWithNext: () => true})).toThrow(/row group/)
    expect(layoutMatrix([], {...options, columns: 'auto'})).toEqual([])
  })
})
