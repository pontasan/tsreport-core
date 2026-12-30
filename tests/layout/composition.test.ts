import { describe, it, expect } from 'vitest'
import {
  createReport, composePages, paginateComposition, compositionPart, compositionMarks, measureRuledTable, reconcilePageAnalyses, compositionIssue, compositionEvidence, emptyCompositionSlots, extractCompositionPage, inferPageSection, paginateSection, PdfImporter, renderToPdf,
  type ImportedPage, type PageAnalysis, type PagePattern, type PageRecord, type PageComposition,
} from '../../src/index.js'

const master = { columns: 3, rows: 2, width: 300, height: 200 }
const pattern: PagePattern = { master, repeat: true, keep: 2, spacing: 'facing' }
function record(n: number): PageRecord {
  return { design: 'a', values: { label: String(n) } }
}
const input = {
  ...master, styles: [], images: {},
  elements: [{
    type: 'frame', clip: false, x: 10, y: 10, width: 280, height: 180,
    elements: [0, 1, 2, 3].map(i => ({
      type: 'staticText', x: i % 3 * 100, y: Math.floor(i / 3) * 100, width: 65, height: 16, text: 'Value ' + i,
    })),
  }],
} as ImportedPage
const analysis: PageAnalysis = {
  left: 0, top: 0, pitchX: 100, pitchY: 100, rows: 2, columns: 3, slots: 'HPPP..', order: 'row',
  fields: [{ name: 'label', x: 0.5, y: 0.2, kind: 'text' }],
}
describe('Reusable page composition', () => {
  it('extracts local records and prints edited data in a continuous book', () => {
    expect(compositionMarks(input)[2]!.x).toBe(242.5)
    const data = extractCompositionPage(input, analysis, 'p')
    const match = inferPageSection([data], 'cards', 1)
    const book: PageComposition = { sections: [match.section], patterns: { cards: match.pattern }, images: {}, designs: data.designs }
    const records = match.section.records
    expect(records[0]!.values.text).toBe('Value 0')
    expect(records.slice(1).map(r => r.values.label)).toEqual(['Value 1', 'Value 2', 'Value 3'])
    records[1]!.values.label = 'Edited'
    records.push(...records.slice(1))
    const doc = composePages(book, 'font', undefined, [{ index: 1, report: {
      template: { page: { width: 400, height: 400 }, bands: { details: [{ height: 10, elements: [] }] } },
      data: { rows: [{}] },
    } }])
    expect(doc.pages.map(p => p.width)).toEqual([300, 400, 300])
    expect(JSON.stringify(doc.pages[0])).toContain('Edited')
    expect(JSON.stringify(input)).not.toContain('Edited')
  })
  it('preserves every continuation and recalculates after deletion', () => {
    const rows = Array.from({ length: 10 }, (_, i) => record(i))
    rows[0]!.heading = true
    const first = paginateSection(pattern, rows)
    expect(first.map(p => p.items.length)).toEqual([6, 5])
    expect(first[1]!.items[0]!.repeated).toBe(true)
    rows.splice(3, 4)
    expect(paginateSection(pattern, rows)).toHaveLength(1)
    expect(() => paginateSection(pattern, rows.slice(0, 1))).toThrow('Heading')
  })
  it('rejects inconsistent observations and unknown fields', () => {
    expect(() => extractCompositionPage(input, { ...analysis, slots: 'PP' }, 'a')).toThrow('grid')
    const data = extractCompositionPage(input, analysis, 'a')
    expect(() => inferPageSection([{ ...data, slots: [0, 1, 2, 5] }], 'x', 1)).toThrow('No pagination')
    const { section } = inferPageSection([data], 'x', 1)
    delete section.records[0]!.values.text
    expect(() => composePages({ sections: [section], patterns: { x: pattern }, designs: data.designs, images: {} }, 'font')).toThrow('Missing')
  })
  it('outputs vector artwork as a new PDF page', () => {
    const p = { ...input, elements: [{ type: 'rectangle' as const, x: 10, y: 10, width: 55, height: 35, backcolor: '#112233' }] }
    const part = extractCompositionPage(p, { ...analysis, slots: 'P.....' }, 'first')
    const { section } = inferPageSection([part], 'x', 1)
    const doc = composePages({ sections: [section], patterns: { x: pattern }, designs: part.designs, images: {} }, 'font')
    const pdf = PdfImporter.open(renderToPdf(doc, { fonts: {} }))
    expect(pdf.pageCount).toBe(1)
    expect(pdf.importPage(0).width).toBe(300)
    pdf.close()
  })
})

it('separates shared borders and namespaces styles when moving records', () => {
  const box = { ...input.elements[0]!, type: 'frame' as const, mode: 'opaque' as const }
  const p = { ...input, elements: [box], styles: [{ name: 'same', fontSize: 9 }] }
  const a = extractCompositionPage(p, analysis, 'a')
  expect(a.designs[a.furniture.design]!.elements).toHaveLength(1)
  const b = extractCompositionPage({ ...p, styles: [{ name: 'same', fontSize: 12 }] }, analysis, 'b')
  const part = compositionPart({ number: 1, master, items: [
    { row: 0, column: 0, record: a.records[1]!, width: 100, height: 100, x: 0, y: 0 },
    { row: 0, column: 1, record: b.records[1]!, width: 100, height: 100, x: 100, y: 0 },
  ] }, { designs: { ...a.designs, ...b.designs }, images: {} }, 'body')
  expect(part.template.styles!.map(s => s.fontSize)).toEqual([9, 12])
  expect(new Set(part.template.styles!.map(s => s.name)).size).toBe(2)
  expect(() => extractCompositionPage(p, { ...analysis, left: -0.0005 }, 'a')).toThrow('grid')
})

it('retains insertion order at one boundary and supports nonuniform page sizes', () => {
  const a = extractCompositionPage(input, analysis, 'a')
  const { section } = inferPageSection([a], 'x', 1)
  const doc = composePages({ sections: [section], patterns: { x: pattern }, designs: a.designs, images: {} }, 'body', undefined,
    [220, 260].map(width => ({ index: 0, report: { template: {
      page: { width, height: 320 }, bands: { details: [{ height: 10, elements: [] }] },
    }, data: { rows: [{}] } } })))
  expect(doc.pages.map(p => p.width)).toEqual([220, 260, 300])
})

it('derives empty trailing rows and distinguishes superposed images from extra records', () => {
  const fields = [{ name: 'photo', kind: 'image' as const, x: 0.5, y: 0.5 }]
  const marks = [
    { x: 10, y: 20, kind: 'text' as const },
    { x: 150, y: 20, kind: 'image' as const },
    { x: 151, y: 20, kind: 'image' as const },
  ]
  const first = { width: 300, height: 245, marks, artwork: new Float64Array(), analysis: { ...analysis, fields, rows: 1, slots: 'HP.' } }
  const second = { ...first, marks: [...marks, { x: 50, y: 120, kind: 'image' as const }],
    analysis: { ...analysis, fields, slots: 'HP..P.' } }
  const plans = reconcilePageAnalyses([first, second])
  expect(plans.map(p => p.slots)).toEqual(['HP....', 'HP.P..'])
  expect(first.analysis.rows).toBe(1)
  expect(reconcilePageAnalyses([first, { ...second, width: 301 }])[0]!.rows).toBe(1)
  expect(reconcilePageAnalyses([first, { ...second, marks: [...marks, { x: 50, y: 120, kind: 'text' }] }])[0]!.rows).toBe(1)
})

it('keeps the wrap-around gap and protects vector-only records', () => {
  const proposal = { ...analysis, fields: [{ kind: 'image' as const, name: 'asset', x: 0.5, y: 0.5 }] }
  const marks = [
    { x: 50, y: 45, kind: 'text' as const }, { x: 140, y: 15, kind: 'text' as const },
    { x: 150, y: 45, kind: 'image' as const }, { x: 250, y: 45, kind: 'image' as const },
    { x: 50, y: 145, kind: 'image' as const },
  ]
  const first = { width: 300, height: 240, marks, analysis: proposal, artwork: new Float64Array() }
  const second = { ...first, marks: marks.slice(0, -1), artwork: new Float64Array([50, 120]) }
  const corrected = reconcilePageAnalyses([first, second])
  expect(corrected.map(p => p.top)).toEqual([0, 0])
  expect(corrected[1]!.slots).toBe('HPPP..')
  expect(emptyCompositionSlots(second)).toEqual([])
  expect(emptyCompositionSlots({ ...second, artwork: new Float64Array() })).toEqual([3])
  expect(compositionIssue({ ...proposal, fields: [{ kind: 'text', name: 'bad-name', x: 1, y: 1 }] }, 300, 240)).toMatch(/field/)
  expect(emptyCompositionSlots(compositionEvidence(input, analysis))).toEqual([])
})

it('distinguishes internal reserved cells from the trailing space for appended data', () => {
  const data = extractCompositionPage(input, { ...analysis, slots: 'P.PP..' }, 'a')
  const { pattern, section } = inferPageSection([data], 'free', 1)
  expect(pattern.master.reserved).toEqual([{ row: 0, column: 1 }])
  section.records.push(record(5))
  const positions = paginateSection(pattern, section.records)[0]!.items
  expect(positions.map(it => it.row * 3 + it.column)).toEqual([0, 2, 3, 4])
})

it('rejoins the source paint stack across furniture and independently editable records', () => {
  const elements = [110, 0, 210, 120].map((x, i) => ({
    type: 'staticText' as const, x, y: 30, width: 40, height: 12, text: 'line' + i,
  }))
  const source = { ...input, elements: [{ type: 'frame' as const, x: 0, y: 0, width: 300, height: 200, elements }] }
  const page = extractCompositionPage(source, { ...analysis, slots: 'PP....' }, 'a')
  const { section, pattern } = inferPageSection([page], 'x', 1)
  section.records[1]!.values.label = 'edited'
  const pdf = composePages({ sections: [section], patterns: { x: pattern }, ...page }, 'font')
  const output = JSON.stringify(pdf.pages[0])
  expect(output.indexOf('edited')).toBeGreaterThan(-1)
  expect(output.indexOf('edited')).toBeLessThan(output.indexOf('line1'))
  expect(output.indexOf('line1')).toBeLessThan(output.indexOf('line2'))
  expect(output.indexOf('line2')).toBeLessThan(output.indexOf('line3'))
})

it('treats adjacent header cells as a spanning row and keeps the individual data cells', () => {
  const source = { ...input, elements: [0, 1, 2, 3].map((i) => ({
    type: 'staticText' as const, x: i % 2 * 100, y: Math.floor(i / 2) * 100, width: 40, height: 20, text: 'r' + i,
  })) }
  const plan = { ...analysis, columns: 2, slots: 'HHPP' }
  expect(compositionIssue(plan, 300, 200)).toBeUndefined()
  const ex = extractCompositionPage(source, plan, 'a')
  expect(ex.slots).toEqual([0, 2, 3])
  expect(ex.records[0]!.placement).toEqual({ columnSpan: 2, rowSpan: 1 })
  expect(ex.records[0]!.values).toEqual({ text: 'r0', text_2: 'r1' })
  expect(inferPageSection([ex], 'test', 1).section.records.length).toBe(3)
  expect(compositionIssue({ ...analysis, slots: 'H.HPP.' }, 300, 200)).toMatch(/Consecutive/)
})

it('lays out the same band template with distinct fields in every detail cell', () => {
  const content = {
    detail: {
      page: { width: 100, height: 100, margins: { left: 0, top: 0, right: 0, bottom: 0 } },
      bands: { details: [{ height: 100, elements: [
        { type: 'rectangle' as const, x: 3, y: 3, width: 92, height: 92 },
        { type: 'textField' as const, x: 5, y: 6, width: 80, height: 17, expression: 'field.label' },
      ] }] },
    },
  }
  const records: PageRecord[] = ['header', 'First', 'Second'].map(label => ({ design: 'a', values: { label } }))
  records[0]!.heading = true
  const book: PageComposition = {
    patterns: { cards: { ...pattern, content } }, sections: [{ pattern: 'cards', records, furniture: [] }],
    designs: { a: { elements: [], fields: {}, styles: [] } }, images: {},
  }
  const doc = composePages(book, 'body')
  expect(doc.pages).toHaveLength(1)
  const output = JSON.stringify(doc.pages)
  expect(output).toContain('First')
  expect(output).toContain('Second')
  expect(output).not.toContain('header')
})

it('keeps a spanning heading on the page with its first detail and frees natural gaps', () => {
  const source = { ...input, height: 400, elements: [] }
  const ex = extractCompositionPage(source, { ...analysis, rows: 4, slots: 'HHHPP.HHHPPP' }, 'a')
  const { pattern, section } = inferPageSection([ex], 'table', 1)
  expect(pattern.master.reserved).toBeUndefined()
  expect(pattern.keep).toBe(1)
  section.records.splice(3, 0, record(5))
  expect(paginateSection(pattern, section.records)[0]!.items[3]!.column).toBe(2)
  section.records.splice(4, 0, record(6))
  const pages = paginateSection(pattern, section.records)
  expect(pages[0]!.items.at(-1)!.record.heading).toBeUndefined()
  expect(pages[1]!.items[0]!.record.heading).toBe(true)
  const partial = extractCompositionPage(source, { ...analysis, slots: 'HH.PPP' }, 'a')
  expect(inferPageSection([partial], 'table', 1).pattern.master.reserved).toBeUndefined()
})

it('joins aligned frame fragments even when an intervening fragment moved', () => {
  const page = extractCompositionPage(input, { ...analysis, slots: 'PPP...' }, 'a')
  const { section, pattern } = inferPageSection([page], 'x', 1)
  const [a, b, c] = section.records
  section.records = [b!, a!, c!]
  const part = compositionPart({
    ...paginateSection(pattern, section.records)[0]!, furniture: page.furniture,
  }, page, 'body')
  const outer = part.template.bands.title!.elements[0]!
  if (outer.type !== 'frame') throw new Error('Missing frame')
  expect(outer.elements).toHaveLength(3)
  const fixed = outer.elements!.find(e => e.x === 10)
  if (fixed?.type !== 'frame') throw new Error('Missing aligned frame')
  expect(fixed.elements).toHaveLength(2)
})

it('keeps detail output within one physical grid page and reports overflow', () => {
  const detail = {
    page: { width: 100, height: 100, margins: { left: 0, top: 0, right: 0, bottom: 0 } },
    bands: { details: [{ height: 100, elements: [
      { type: 'textField' as const, x: 0, y: 0, width: 90, height: 20, expression: 'field.label' },
    ] }] },
  }
  const book: PageComposition = {
    patterns: { x: { ...pattern, content: { detail } } },
    sections: [{ pattern: 'x', records: Array.from({ length: 6 }, (_, i) => record(i)), furniture: [] }],
    designs: { a: { elements: [], fields: {}, styles: [] } }, images: {},
  }
  expect(composePages(book, 'body').pages).toHaveLength(1)
  detail.bands.details[0]!.height++
  expect(() => composePages(book, 'body')).toThrow('exceeds fixed box height')
})

it('recognizes a single title over a row and interior reserved slots in column order', () => {
  const empty = { ...input, elements: [] }
  const title = extractCompositionPage(empty, { ...analysis, slots: 'H..PPP' }, 'a')
  expect(title.records[0]!.placement?.columnSpan).toBe(3)
  expect(inferPageSection([title], 'grid', 1).pattern.keep).toBe(1)
  const column = extractCompositionPage(empty, {
    ...analysis, slots: '.HPP.PPP.PPHPP.PPP.P', columns: 1, rows: 20, order: 'column', pitchY: 10,
  }, 'b')
  expect(column.master.reserved?.map(cell => cell.row)).toEqual([0, 4, 8, 14, 18])
  expect(inferPageSection([column], 'grid', 1).section.records).toHaveLength(15)
})

it.each([undefined, 'flow'] as const)('insets fixed child content without moving its clip (%s)', layoutMode => {
  const page = { width: 200, height: 200, margins: { left: 0, right: 0, top: 0, bottom: 0 } }
  const child = { height: 30, elements: [{ type: 'staticText' as const, text: 'abc', x: 1, y: 1, width: 30, height: 18 }] }
  function render() {
    return createReport({
      layoutMode, page, bands: { details: [{ height: 100, elements: [{
        type: 'subreport', templateExpression: "'child'", x: 5, y: 5, width: 100, height: 80, fixedBox: true,
      }] }] },
    }, { rows: [{}] }, { resolveSubreportTemplate: () => ({ template: {
      page: { ...page, margins: { ...page.margins, left: 9 } }, bands: { details: [child] },
    } }) })
  }
  const group = render().pages[0]!.children[0]!
  if (group.type !== 'group') throw new Error('Missing parent band')
  expect(group.children[0]).toMatchObject({ clip: true, x: 5, width: 100, children: [{ x: 9, width: 91 }] })
  child.height = 81
  expect(render).toThrow('exceeds fixed box height')
})

it('distinguishes the fixed top row from the space left by a column wrap', () => {
  const data = extractCompositionPage({ ...input, elements: [] }, {
    ...analysis, rows: 5, columns: 2, pitchY: 40, slots: '..HHPPPP.P', order: 'column',
  }, 'a')
  expect(data.master.reserved).toEqual([{ row: 0, column: 0 }, { row: 0, column: 1 }])
  const { pattern, section } = inferPageSection([data], 'x', 1)
  section.records.splice(3, 0, record(6))
  expect(paginateSection(pattern, section.records)[0]!.items[3]).toMatchObject({ row: 4, column: 0 })
})

it.each([
  ['HP..HP..', 4, 'row'], ['HPPP..HP.', 3, 'row'],
  ['HP..HHP.', 4, 'row'], ['HHPH.P..', 2, 'column'],
] as const)('retains an explicit track break in %s', (slots, columns, order) => {
  const data = extractCompositionPage({ ...input, width: 400, height: 400, elements: [] }, {
    ...analysis, rows: slots.length / columns, columns, slots, order,
  }, 'a')
  const { pattern, section } = inferPageSection([data], 'x', 1)
  expect(pattern.master.reserved).toBeUndefined()
  const headers = section.records.filter(r => r.heading)
  expect(headers[1]!.placement?.breakBefore).toBe('track')
  expect(paginateSection(pattern, section.records)[0]!.items.map(p => p.row * columns + p.column)).toEqual(data.slots)
})

it('derives a heading break from the fitted keep count when tracks have interior holes', () => {
  const ex = extractCompositionPage({ ...input, width: 600, elements: [] }, {
    ...analysis, columns: 6, slots: 'H..P..H.PPP.',
  }, 'a')
  const { pattern, section } = inferPageSection([ex], 'mixed', 1)
  expect(pattern.keep).toBe(1)
  expect(section.records[2]!.placement?.breakBefore).toBe('track')
  expect(ex.records[2]!.placement).toBeUndefined()
})

it.each(['row', 'column'] as const)('retains blank tracks after a partial heading in %s order', order => {
  const slots = order === 'row' ? '.H......P' : '...H....P'
  const ex = extractCompositionPage({ ...input, height: 300, elements: [] }, {
    ...analysis, rows: 3, slots, order,
  }, 'a')
  const { pattern, section } = inferPageSection([ex], 'gap', 1)
  expect(ex.master.reserved).toHaveLength(6)
  const [page] = paginateSection(pattern, section.records)
  expect(page!.items.map(item => item.row * 3 + item.column)).toEqual(ex.slots)
})

it('fits a two-detail keep across pages with both spanning and single-slot headings', () => {
  const pages = ['HHHP..', 'HPP...'].map((slots, i) =>
    extractCompositionPage({ ...input, elements: [] }, { ...analysis, slots }, String(i)))
  const { pattern, section } = inferPageSection(pages, 'mixed', 1)
  expect(pattern.keep).toBe(2)
  expect(paginateSection(pattern, section.records).map(page =>
    page.items.map(item => item.row * 3 + item.column))).toEqual([[0, 3], [0, 1, 2]])
})

it('does not cap the section keep count at the size of a short group before a page break', () => {
  const pages = ['H.PPHP..', 'H.PPPPPP'].map((slots, i) =>
    extractCompositionPage({ ...input, width: 400, elements: [] }, { ...analysis, columns: 4, slots }, String(i)))
  const { pattern, section } = inferPageSection(pages, 'mixed', 1)
  expect(pattern.keep).toBe(2)
  expect(paginateSection(pattern, section.records).map(page =>
    page.items.map(item => item.row * 4 + item.column))).toEqual([[0, 2, 3, 4, 5], [0, 2, 3, 4, 5, 6, 7]])
})

it('locates each facing grid from repeated photo centres across different columns', () => {
  const fields = [{ name: 'photo', kind: 'image' as const, x: 0.5, y: 0.5 }]
  function page(left: number) {
    const marks = [
      { x: left + 10, y: 20, kind: 'text' as const },
      { x: left + 150, y: 20, kind: 'image' as const },
      { x: left + 250, y: 20, kind: 'image' as const },
      { x: left + 50, y: 120, kind: 'image' as const },
    ]
    return { width: 350, height: 210, marks, artwork: new Float64Array(), analysis: { ...analysis, fields } }
  }
  const left = page(5), right = page(25)
  expect(reconcilePageAnalyses([left, right]).map(p => p.left)).toEqual([5, 25])
  expect(right.analysis.left).toBe(0)
  const ambiguous = { ...right, marks: right.marks.concat(left.marks) }
  expect(reconcilePageAnalyses([left, ambiguous])[1]!.left).toBe(0)
})

it('requires a caption and a matching detail photo position to correct a proposed heading', () => {
  const fields = [{ name: 'photo', kind: 'image' as const, x: 0.5, y: 0.5 }]
  const marks = [
    { x: 10, y: 30, kind: 'text' as const },
    { x: 150, y: 20, kind: 'image' as const },
    { x: 250, y: 20, kind: 'image' as const },
    { x: 50, y: 120, kind: 'image' as const },
  ]
  const a = { width: 300, height: 200, marks, artwork: new Float64Array(), analysis: { ...analysis, fields } }
  const b = { ...a, analysis: { ...a.analysis, slots: 'HPPHP.' }, marks: [...marks, { x: 150, y: 120, kind: 'image' as const }] }
  expect(reconcilePageAnalyses([a, b])[1]!.slots).toBe('HPPHP.')
  b.marks.push({ x: 35, y: 160, kind: 'text' })
  expect(reconcilePageAnalyses([a, b])[1]!.slots).toBe('HPPPP.')
  b.marks[3] = { x: 50, y: 140, kind: 'image' }
  expect(reconcilePageAnalyses([a, b])[1]!.slots).toBe('HPPHP.')
})

it('preserves edge captions and assigns displaced photos to the nearest column centre', () => {
  function page(left: number, suggested: number, x: number, width: number) {
    const marks = [{ kind: 'text' as const, x: left + 8, y: 10 }]
    const photos = []
    for (let i = 1; i < 6; i++) {
      const origin = left + (i % 3) * 100, y = Math.floor(i / 3) * 100
      photos.push({ kind: 'image' as const, x: origin + 30, y: y + 20 })
      marks.push({ kind: 'text', x: origin + 85, y: y + 50 })
    }
    const fields = [{ name: 'picture', kind: 'image' as const, x, y: 0.2 }]
    return { width, height: 200, marks: [...marks, ...photos], artwork: new Float64Array(),
      analysis: { ...analysis, left: suggested, slots: 'HPPPPP', fields } }
  }
  const correct = page(20, 20, 0.5, 340)
  expect(reconcilePageAnalyses([correct, correct]).map(a => a.left)).toEqual([20, 20])
  const a = page(40, 40, 0.3, 420), b = page(5, 40, 0.3, 420)
  expect(reconcilePageAnalyses([a, b]).map(a => [a.left, a.slots])).toEqual([[40, 'HPPPPP'], [5, 'HPPPPP']])
})

it('uses measured horizontal rules to bind variable-height rows without filling blank intervals', () => {
  const page = { ...input, width: 100, height: 100, elements: [
    ...[15, 32, 55, 80].map(y => ({ type: 'rectangle' as const, x: 0, y: y - 0.1, width: 100, height: 0.2 })),
    ...[5, 20, 40, 85].flatMap(y => [10, 50].map(x => ({
      type: 'staticText' as const, x, y, width: 12, height: 5, text: String(y),
    }))),
  ] }
  const plan = { ...analysis, rows: 5, columns: 1, pitchY: 20, slots: 'PPPPP' }
  const measured = measureRuledTable(page, plan)!
  expect(measured.rowEdges).toEqual([0, 15, 32, 55, 80, 100])
  expect(measured.slots).toBe('PPP.P')
  expect(emptyCompositionSlots(compositionEvidence(page, measured))).toEqual([])
  const photo = (y: number) => ({ type: 'image' as const, x: 2, y, width: 5, height: 5, source: 'picture' })
  const mixed = { ...plan, fields: [...plan.fields, { name: 'picture', kind: 'image' as const, x: 0.05, y: 0.5 }] }
  const one = { ...page, elements: [...page.elements, photo(65), photo(66), photo(67)] }
  expect(measureRuledTable(one, mixed)?.slots).toBe('PPPPP')
  const cards = { ...page, elements: [...page.elements, photo(5), photo(25), photo(45), photo(65), photo(85)] }
  expect(measureRuledTable(cards, mixed)).toBeUndefined()
  const data = extractCompositionPage(page, measured, 't')
  expect(data.master.rowWeights).toEqual([15, 17, 23, 25, 20])
  const { pattern, section } = inferPageSection([data], 'table', 1)
  expect(paginateSection(pattern, section.records)[0]!.items.map(i => i.y)).toEqual([0, 15, 32, 80])
  expect(compositionIssue({ ...measured, rowEdges: [0, 15, 32, 32, 80, 100] }, 100, 100)).toMatch(/boundaries/)
  expect(measureRuledTable({ ...page, elements: page.elements.slice(4) }, plan)).toBeUndefined()
})

it('measures a repeated text grid from independent column and row rules', () => {
  const page = { ...input, width: 130, height: 90, elements: [0, 30, 60].flatMap(y =>
    [5, 65].flatMap(x => [
      { type: 'rectangle' as const, x, y: y + 29.9, width: 55, height: 0.2 },
      { type: 'staticText' as const, x: x + 1, y: y + 5, width: 10, height: 8, text: 'X' },
      { type: 'staticText' as const, x: x + 25, y: y + 5, width: 10, height: 8, text: 'Y' },
    ])) }
  const plan = { ...analysis, columns: 2, rows: 3, pitchX: 60, pitchY: 30, slots: 'PPPP' }
  expect(measureRuledTable(page, plan)).toMatchObject({ left: 5, pitchX: 60, slots: 'PPPPPP' })
  expect(measureRuledTable(page, { ...plan, rows: 2 })).toBeUndefined()
  expect(compositionIssue(plan, 130, 90)).toMatch(/count/)
})

it('retains narrow rows and separates a one-line heading from wrapped detail text', () => {
  const rules = (values: number[]) => values.map(y => ({
    type: 'rectangle' as const, x: 0, y: y - 0.1, width: 100, height: 0.2,
  }))
  const body = (values: number[]) => values.flatMap(y => [0, 50].map(x => ({
    type: 'staticText' as const, x, y: y - 2, width: 20, height: 4, text: String(y),
  })))
  const plan = { ...analysis, rows: 4, columns: 1, pitchY: 25, slots: 'HPPP' }
  const page = { ...input, width: 100, height: 100, elements: [
    ...rules([15, 35, 80]), ...body([5, 25, 40, 52, 68, 90]),
  ] }
  expect(measureRuledTable(page, plan)?.slots).toBe('HPPP')
  const bordered = { ...page, elements: [...rules([0.25, 20, 21.5, 40, 60, 80, 99.75]), ...body([10, 30, 50, 70, 90])] }
  const regular = { ...plan, rows: 5, pitchY: 20, slots: 'HPPPP' }
  expect(measureRuledTable(bordered, regular)).toMatchObject({ rowEdges: [0, 20, 40, 60, 80, 100], slots: 'HPPPP' })
  const split = { ...page, elements: [...rules([20, 21.5, 40, 60, 80]), ...body([10, 30, 50, 70, 90])] }
  expect(measureRuledTable(split, { ...regular, rows: 6, pitchY: 100 / 6, slots: 'H.PPPP' })?.slots).toBe('H.PPPP')
  split.elements.push(...body([21]))
  expect(measureRuledTable(split, regular)?.slots).toBe('HPPPPP')
  const narrow = { ...page, height: 108, elements: [...rules([12, 24, 60, 72]), ...body([5, 16, 34, 65, 80])] }
  expect(measureRuledTable(narrow, { ...plan, pitchY: 27 })?.rowEdges).toEqual([0, 12, 24, 60, 72, 108])
  const text = [5, 25, 45, 65, 85].map(y => ({
    type: 'path' as const, x: 0, y, width: 60, height: 8, d: 'M0 0L60 0', compositionText: { value: 'a', size: 8 },
  }))
  expect(measureRuledTable({ ...page, elements: [...text, ...body([8, 28, 48, 68, 88])] }, plan)).toBeUndefined()
})

it('keeps right-edge artwork inside a proposed photographic grid', () => {
  const a = { ...analysis, left: 20, fields: [{ name: 'photo', kind: 'image' as const, x: 0.5, y: 0.2 }] }
  const evidence = { width: 340, height: 200, analysis: a, artwork: new Float64Array([315, 40]), marks: [
    { x: 40, y: 20, kind: 'text' as const },
    { x: 150, y: 20, kind: 'image' as const },
    { x: 250, y: 20, kind: 'image' as const },
    { x: 50, y: 120, kind: 'image' as const },
  ] }
  expect(reconcilePageAnalyses([evidence, evidence]).map(p => p.left)).toEqual([20, 20])
})

it('keeps the paint layer of each continued heading and shares the edited field', () => {
  const heading = { ...record(0), heading: true }
  const pages = [heading, { ...heading, design: 'continued' }].map((h, i) => ({
    master, records: [h, ...Array.from({ length: 5 }, (_, j) => record(i * 5 + j + 1))],
    slots: [0, 1, 2, 3, 4, 5], furniture: record(99),
  }))
  const fit = inferPageSection(pages, 'grid', 4)
  const book = { patterns: { grid: fit.pattern }, sections: [fit.section] }
  const sheets = paginateComposition(book, 4)
  const repeated = sheets[1]!.items[0]!
  expect(repeated.record).toBe(sheets[0]!.items[0]!.record)
  expect(repeated.repeatDesign).toBe('continued')
  repeated.record.values.label = 'Revised'
  const part = compositionPart(sheets[1]!, { images: {}, designs: {
    a: { elements: [], fields: {}, styles: [] },
    continued: { elements: [{ type: 'staticText', x: 1, y: 1, width: 30, height: 12, text: 'Initial' }],
      fields: { '0': 'label' }, styles: [] },
  } }, 'body')
  expect(JSON.stringify(part.template)).toContain('Revised')
  expect(fit.section.records[0]!.values.label).toBe('Revised')
  expect(heading).not.toHaveProperty('repeatDesigns')
})

describe('Repeated full-width headings with divided details', () => {
  const plan: PageAnalysis = { ...analysis, columns: 2, rows: 3, pitchX: 80, pitchY: 40, slots: 'PPPPPP',
    fields: [{ kind: 'image', name: 'photo', x: .5, y: .5 }] }
  const bands = [[10, 40], [51, 80], [91, 130]] as const
  const page: ImportedPage = { ...input, elements: bands.flatMap(([y, end]) => [
    { type: 'staticText', x: 20, y: y - 9, width: 60, height: 7, text: 'Group' },
    { type: 'path', x: 130, y, width: 120, height: 0, d: 'M0 0L-120 0', stroke: 'black' },
    { type: 'path', x: 60, y: y + 1, width: 0, height: end - y - 1, d: 'M0 0V-' + (end - y - 1),
      stroke: 'black', affineTransform: [1, 0, 0, -1, 0, 0] },
    { type: 'staticText', x: 14, y: y + 3, width: 12, height: 6, text: 'Left' },
    { type: 'staticText', x: 62, y: y + 3, width: 6, height: 6, text: 'Right' },
  ]) }

  it('uses signed endpoints and measured weights for occupancy, extraction and pagination', () => {
    const measured = measureRuledTable(page, plan)!
    expect(measured).toMatchObject({ slots: 'HHPPHHPPHHPP', rowEdges: [0, 10, 40, 51, 80, 91, 130], columnEdges: [10, 60, 130] })
    const evidence = compositionEvidence(page, measured)
    expect(emptyCompositionSlots(evidence)).toEqual([])
    expect(reconcilePageAnalyses([evidence, evidence])).toEqual([measured, measured])
    const sheet = extractCompositionPage(page, { ...measured, fields: [] }, 's')
    expect(sheet.master.columnWeights).toEqual([50, 70])
    expect(sheet.designs[sheet.furniture.design]!.elements).toHaveLength(3)
    for (const r of sheet.records) {
      expect(sheet.designs[r.design]!.elements.filter(e => e.type === 'path')).toHaveLength(r.heading ? 1 : 0)
    }
    expect(sheet.records.map(r => Object.values(r.values))).toEqual(Array(3).fill([['Group'], ['Left'], ['Right']]).flat())
    const { pattern, section } = inferPageSection([sheet], 'table', 1)
    const pages = paginateComposition({ patterns: { table: pattern }, sections: [section] })
    expect(pages).toHaveLength(1)
    expect(pages[0]!.items.map(i => [i.x, i.width])).toEqual(Array(3).fill([[10, 120], [10, 50], [60, 70]]).flat())
    expect(measureRuledTable(page, measured)).toBeUndefined()
    for (const columnEdges of [[10, 130], [10, 10, 130], [10, NaN, 130], [0, 60, 130], [10, 60, 140]]) {
      expect(compositionIssue({ ...measured, columnEdges }, 300, 200)).toMatch(/column boundaries/)
    }
  })

  it('keeps a complete final text line and ignores the next table and clipped rules', () => {
    const elements: ImportedPage['elements'] = [
      ...page.elements,
      { type: 'staticText', x: 25, y: 37, width: 15, height: 4, text: 'End' },
      { type: 'line', x: 10, y: 135, width: 120, height: 0 },
      { type: 'frame', x: 0, y: 0, width: 30, height: 100, clip: true,
        elements: [{ type: 'line', x: 42, y: 12, width: 0, height: 25 }] },
    ]
    const measured = measureRuledTable({ ...page, elements }, plan)!
    expect(measured.rowEdges).toEqual([0, 10, 41, 51, 80, 91, 130])
    const sheet = extractCompositionPage({ ...page, elements }, measured, 's')
    expect(sheet.designs[sheet.furniture.design]!.elements.some(e => e.type === 'frame')).toBe(true)
  })

  it('separates earlier artwork from the repeated heading across a whitespace gap', () => {
    const elements: ImportedPage['elements'] = [
      { type: 'staticText', text: 'Chart', x: 12, y: 0, width: 35, height: 2 },
      ...page.elements.map(e => ({ ...e, y: e.y + 11 })),
    ]
    const source = { ...page, elements }
    const measured = measureRuledTable(source, { ...plan, pitchY: 45 })!
    expect(measured.top).toBe(7)
    const sheet = extractCompositionPage(source, measured, 's')
    expect(Object.values(sheet.furniture.values)).toEqual(['Chart'])
    expect(Object.values(sheet.records[0]!.values)).toEqual(['Group'])
  })

  it('requires a complete, consistent grid with no split content or missing details', () => {
    for (const i of [0, 1, 2, 3, 4, 7, 12]) {
      expect(measureRuledTable({ ...page, elements: page.elements.filter((_, j) => i !== j) }, plan)).toBeUndefined()
    }
    for (const extra of [
      { type: 'image' as const, x: 50, y: 14, width: 20, height: 15, source: 'photo' },
      { type: 'staticText' as const, x: 20, y: 35, width: 20, height: 10, text: 'X' },
      { type: 'line' as const, x: 50, y: 12, width: 0, height: 26 },
    ]) expect(measureRuledTable({ ...page, elements: [...page.elements, extra] }, plan)).toBeUndefined()
    const shifted = structuredClone(page)
    shifted.elements[7]!.x++
    expect(measureRuledTable(shifted, plan)).toBeUndefined()
  })
})
