import { expect, it } from 'vitest'
import { assembleComposition, paginateComposition, compositionEvidence, compositionIssue, emptyCompositionSlots, extractCompositionPage, inferPageSection,
  paginateSection, reconcilePageAnalyses, type ImportedPage, type PageAnalysis } from '../../src/index.js'

const grid: PageAnalysis = { left: 0, top: 0, pitchX: 100, pitchY: 100, columns: 3, rows: 2, order: 'row',
  slots: 'PPPPPP', fields: [{ kind: 'image', name: 'photo', x: .5, y: .25 },
    { kind: 'text', name: 'code', x: .2, y: .6 }, { kind: 'text', name: 'price', x: .6, y: .6 }] }

function card(x: number, y: number, width: number, n: number) {
  return [
    { type: 'image' as const, x: x + width / 2 - 15, y: y + 10, width: 30, height: 30, source: 'pic' + n },
    { type: 'staticText' as const, x: x + width * .2 - 5, y: y + 55, width: 10, height: 10, text: 'A-' + n },
    { type: 'staticText' as const, x: x + width * .6 - 5, y: y + 55, width: 10, height: 10, text: '$' + n },
  ]
}
const first = [0, 1, 2].flatMap(i => card(i * 100, 0, 100, i))
function page(elements: ImportedPage['elements']) {
  return { width: 300, height: 210, images: {}, elements, styles: [] } as ImportedPage
}
function measure(input: ImportedPage, plan = grid) {
  const evidence = compositionEvidence(input, plan)
  const analysis = reconcilePageAnalyses([evidence])[0]!
  expect(compositionIssue(analysis, input.width, input.height)).toBeUndefined()
  expect(emptyCompositionSlots({ ...evidence, analysis })).toEqual([])
  const sheet = extractCompositionPage(input, analysis, '0')
  const { pattern, section } = inferPageSection([sheet], 'page', 1)
  const pages = paginateSection(pattern, section.records, 1)
  expect(pages).toHaveLength(1)
  return { analysis, sheet, items: pages[0]!.items }
}

it('measures mixed row pitches before assigning text and pictures to their records', () => {
  const input = page([...first, ...card(0, 100, 150, 3), ...card(150, 100, 150, 4)])
  const { analysis, sheet, items } = measure(input)
  expect(analysis.rowColumns).toEqual([3, 2])
  expect(items).toHaveLength(5)
  expect(items.map(item => Math.round(item.width))).toEqual([100, 100, 100, 150, 150])
  expect(sheet.records[4]!.values).toEqual({ code: 'A-4', price: '$4', photo: 'pic4' })
  expect(items[4]!.x).toBeCloseTo(150)
  expect(sheet.master.reserved).toBeUndefined()
  expect(compositionEvidence(input, analysis).analysis).toBe(analysis)
  expect(grid.slots).toBe('PPPPPP')
})

it('requires two distinct detail witnesses before correcting unused or heading slots', () => {
  const cards = page([...first, ...card(0, 100, 100, 3), ...card(100, 100, 100, 4)])
  const { analysis, sheet } = measure(cards, { ...grid, order: 'column', slots: 'PPPH..' })
  expect(analysis.slots).toBe('PPPPP.')
  expect(sheet.records.some(r => r.heading)).toBe(false)
  const sparse = { ...grid, slots: 'P.....' }
  expect(compositionEvidence(cards, sparse).analysis).toBe(sparse)
  const noPhoto = page([...first, ...card(0, 100, 100, 3).slice(1)])
  const proposed = { ...grid, slots: 'PPP...' }
  expect(compositionEvidence(noPhoto, proposed).analysis).toBe(proposed)
})

it('keeps incomplete rows at their original pitch and preserves a real heading', () => {
  const partial = { ...grid, slots: 'PPPPP.' }
  const input = page([...first, ...card(0, 100, 100, 3), ...card(100, 100, 100, 4)])
  expect(compositionEvidence(input, partial).analysis).toBe(partial)
  const heading = { ...grid, slots: 'PPPHPP' }
  const other = page([...first, ...card(100, 100, 100, 4), ...card(200, 100, 100, 5),
    { type: 'staticText', x: 5, y: 110, width: 20, height: 10, text: 'Title' }])
  expect(compositionEvidence(other, heading).analysis).toBe(heading)
})

it('measures a separate partial row of small photographed cards below a full grid', () => {
  const input = page([...first, ...card(0, 100, 50, 3), ...card(50, 100, 50, 4)])
  const one = { ...grid, rows: 1, slots: 'PPP' }
  const { analysis, items } = measure(input, one)
  expect(analysis.rowEdges).toEqual([0, 100, 200])
  expect(items.map(item => Math.round(item.width))).toEqual([100, 100, 100, 50, 50])
  expect(items.map(item => item.record.values.code)).toEqual(['A-0', 'A-1', 'A-2', 'A-3', 'A-4'])
  expect(compositionEvidence(page([...first, ...card(0, 100, 50, 3)]), one).analysis).toBe(one)
})

it('rejects inconsistent row capacities and holes within measured tracks', () => {
  for (const rowColumns of [[3], [3, 0], [2, 3], [3, 4]]) {
    expect(compositionIssue({ ...grid, rowColumns }, 300, 200)).toMatch(/row widths/)
  }
  expect(compositionIssue({ ...grid, slots: 'PPPP.P', rowColumns: [3, 3] }, 300, 200)).toMatch(/row widths/)
})


it('preserves continuous pagination when full mixed rows cover every physical column', () => {
  const input = page([...first, ...card(0, 100, 150, 3), ...card(150, 100, 150, 4)])
  const { sheet } = measure(input)
  const book = assembleComposition([sheet, sheet, sheet])
  expect(book.sections).toHaveLength(1)
  expect(paginateComposition(book).map(p => p.items.length)).toEqual([5, 5, 5])
})

it('does not reinterpret empty trailing rows or create a row cutting off its own labels', () => {
  const input = { ...page([...first, ...card(0, 100, 150, 3), ...card(150, 100, 150, 4)]), height: 300 }
  const extra = { ...grid, rows: 3, slots: 'PPPPPP...' }
  expect(compositionEvidence(input, extra).analysis).toBe(extra)
  const one = { ...grid, rows: 1, slots: 'PPP', fields: grid.fields.map(f => f.kind === 'text' ? { ...f, y: 1 } : f) }
  const small = page([...first, ...card(0, 100, 50, 3), ...card(50, 101, 50, 4)])
  expect(compositionEvidence(small, one).analysis).toBe(one)
})
