import { compositionPart } from '../../src/layout/composition.js'
import { expect, it } from 'vitest'
import { encodePngRgba } from '../../src/image/png-encoder.js'
import { saveComposition, openComposition, pageLayoutFromComposition, emptyLayout, packAssets, unpackAssets, compositionFieldElements, compositionImageStats, pageLayoutFromReports, openPageLayout, savePageLayout, compositionBindingIssue, compositionCells, bindCompositionCells, inferPageSection, paginateComposition, compositionMarks, extractCompositionPage, type ImportedPage, type PageAnalysis } from '../../src/index.js'

const plan: PageAnalysis = { rows: 1, columns: 2, pitchX: 100, pitchY: 100, top: 0, left: 0, order: 'row', slots: 'PP',
  fields: [{ kind: 'text', name: 'itemCode', x: .25, y: .65 }, { kind: 'text', name: 'unit_price', x: .75, y: .65 },
    { kind: 'image', name: 'photo', x: .5, y: .3 }] }

function text(x: number, value: string, y = 65) {
  return { type: 'staticText' as const, x: x - 5, y: y - 5, width: 10, height: 10, text: value }
}
function image(x: number, source: string, size = 40) {
  return { type: 'image' as const, x: x - size / 2, y: 30 - size / 2, width: size, height: size, source }
}
function page(elements: ImportedPage['elements'], images: ImportedPage['images'] = {}) {
  return { elements, width: 200, height: 100, styles: [], images } as ImportedPage
}

it('assigns semantic roles across overlapping labels without reordering or losing any runs', () => {
  const source = page([text(75, '42'), text(25, 'title'), text(62, ' $12.50 '), text(37, 'AX-23'),
    text(130, 'B2'), text(165, '１，０００円'), text(174, 'note')])
  const ex = extractCompositionPage(source, { ...plan, fields: [...plan.fields,
    { kind: 'text', name: 'text_2', x: .25, y: .65 }] }, '0')
  expect(ex.records[0]!.values).toMatchObject({ unit_price: ' $12.50 ', itemCode: 'AX-23', text_2: 'title' })
  expect(ex.records[1]!.values).toMatchObject({ unit_price: '１，０００円', itemCode: 'B2' })
  expect(Object.values(ex.records[0]!.values)).toEqual(['42', 'title', ' $12.50 ', 'AX-23'])
  expect(ex.designs['0_0']!.fields).toMatchObject({ '2': 'unit_price', '3': 'itemCode' })
})

it('keeps ambiguous, distant and split text addressable without guessing a price', () => {
  const source = page([text(70, '$15'), text(80, '$20'), text(50, '$10'), text(105, '$25'), text(175, '$'), text(170, 'detail')])
  const ex = extractCompositionPage(source, plan, '0')
  for (const r of ex.records) expect(r.values).not.toHaveProperty('unit_price')
  expect(Object.values(ex.records[0]!.values)).toEqual(['$15', '$20', '$10'])
  expect(Object.values(ex.records[1]!.values)).toEqual(['$25', '$', 'detail'])
})

it('assigns clipped photographs by their visible centres, keeping the distinct foreground above a shared background', () => {
  const source = page([{ type: 'frame', x: 0, y: 0, width: 200, height: 100, clip: true, elements: [
    { type: 'frame', x: 0, y: 0, width: 200, height: 60, clip: true, elements: [
      image(50, 'a'), image(52, 'b', 16), image(150, 'c'), image(150, 'd', 16), image(240, 'outside'),
    ] },
  ] }], { a: Uint8Array.of(0), b: Uint8Array.of(1), c: Uint8Array.of(0), d: Uint8Array.of(2) })
  expect(compositionMarks(source).map(m => m.x)).toEqual([50, 52, 150, 150])
  const ex = extractCompositionPage(source, plan, '0')
  expect(ex.records.map(r => r.values)).toEqual([{ image: 'a', photo: 'b' }, { image: 'c', photo: 'd' }])
  expect(ex.designs['0_0']!.fields).toEqual({ '0.0.0': 'image', '0.0.1': 'photo' })
  expect(ex.designs['0_-1']!.paint!.indices).toContain(6)
})

it('intersects nested clipping bounds before deciding which cell owns an image', () => {
  const source = page([{ type: 'frame', x: 0, y: 0, width: 95, height: 100, clip: true, elements: [
    { type: 'frame', x: 0, y: 0, width: 200, height: 100, clip: true, elements: [image(105, 'a')] },
  ] }, text(150, 'next')])
  expect(compositionMarks(source)[0]!.x).toBe(90)
  expect(extractCompositionPage(source, plan, '0').records[0]!.values.photo).toBe('a')
})


it('reserves unmatched explicit names and never exposes a clipped-out label as a product', () => {
  const source = page([{ type: 'frame', x: 0, y: 0, width: 10, height: 100, clip: true, elements: [text(25, 'H-123')] },
    image(10, 'a'), image(40, 'b'), text(175, 'plain')])
  const fields: PageAnalysis['fields'] = [...plan.fields.slice(0, 2),
    { kind: 'image', name: 'image', x: .25, y: .3 }, { kind: 'text', name: 'text', x: 0, y: .65 }]
  const ex = extractCompositionPage(source, { ...plan, fields }, '0')
  expect(ex.records[0]!.values).toEqual({ image_2: 'a', image_3: 'b' })
  expect(ex.records[1]!.values).toEqual({ text_2: 'plain' })
  expect(compositionMarks(source).map(m => m.value)).toEqual(['a', 'b', 'plain'])
})

it('separates numeric identifiers, units and prices with notes', () => {
  const source = page([text(30, '100W'), text(25, '001234'), text(70, '¥1,000(税込)'), text(75, '2'),
    text(125, '50mm'), text(175, '25.00')])
  const ex = extractCompositionPage(source, plan, '0')
  expect(ex.records[0]!.values).toMatchObject({ itemCode: '001234', unit_price: '¥1,000(税込)' })
  expect(ex.records[1]!.values).toEqual({ text: '50mm', unit_price: '25.00' })
})

it('keeps multiple price rows paired in reading order and skips reserved suffixes together', () => {
  const source = page([text(75, '$20', 80), text(25, 'A1', 15), text(25, 'C3', 80), text(25, 'B2', 55),
    text(75, '$10', 16), text(125, 'D4', 30), text(175, '$30', 65)])
  const ex = extractCompositionPage(source, { ...plan, fields: [...plan.fields,
    { kind: 'text', name: 'unit_price_2', x: .9, y: .9 }] }, '0')
  expect(ex.records[0]!.values).toMatchObject({ itemCode: 'A1', unit_price: '$10', itemCode_3: 'C3', unit_price_3: '$20' })
  expect(ex.records[0]!.values).not.toHaveProperty('itemCode_2')
  expect(ex.records[1]!.values).not.toHaveProperty('itemCode')
  expect(ex.records[1]!.values).not.toHaveProperty('unit_price')
  expect(Object.values(ex.records[0]!.values)).toEqual(['$20', 'A1', 'C3', 'B2', '$10'])
})

it('does not automatically pair competing amounts or reverse the declared column order', () => {
  const source = page([text(25, 'A1'), text(55, '$15'), text(75, '$18'), text(140, '$3'), text(160, 'A2')])
  const ex = extractCompositionPage(source, plan, '0')
  for (const r of ex.records) {
    expect(r.values).not.toHaveProperty('unit_price')
    expect(r.values).not.toHaveProperty('itemCode')
  }
})

it('keeps the independent roles of a vertical price layout', () => {
  const source = page([text(25, 'A1', 20), text(25, '$15', 80), text(125, 'A2', 20), text(125, '$3', 80)])
  const ex = extractCompositionPage(source, { ...plan, fields: [
    { kind: 'text', name: 'code', x: .25, y: .2 }, { kind: 'text', name: 'price', x: .25, y: .8 },
  ] }, '0')
  expect(ex.records.map(r => r.values)).toEqual([{ code: 'A1', price: '$15' }, { code: 'A2', price: '$3' }])
})

it('pairs a numeric identifier despite unrelated alphanumeric text on another line', () => {
  const source = page([text(25, '001234'), text(75, '$15'), text(25, 'IP65', 35),
    { ...text(125, 'B2'), y: 62, height: 8 }, { ...text(175, '$30'), y: 52, height: 18 }])
  const ex = extractCompositionPage(source, plan, '0')
  expect(ex.records[0]!.values).toMatchObject({ itemCode: '001234', unit_price: '$15' })
  expect(ex.records[1]!.values).toEqual({ itemCode: 'B2', unit_price: '$30' })
})

it('keeps unresolved competing prices out of an adjacent unrelated label', () => {
  const source = page([text(25, 'A2'), text(60, '$15'), text(85, '$19'), text(50, 'label'), text(130, 'B2')])
  const ex = extractCompositionPage(source, { ...plan, fields: [...plan.fields,
    { kind: 'text', name: 'title', x: .60, y: .66 }] }, '0')
  expect(ex.records[0]!.values).toEqual({ text: 'A2', text_2: '$15', text_3: '$19', title: 'label' })
})

it('retains independent numeric and alphanumeric fields near a confirmed pair', () => {
  const source = page([text(25, 'A1'), text(75, '$15'), text(50, '10', 30), text(25, 'E26', 40),
    text(125, '００１２３４'), text(175, '$18'), text(125, 'IP65', 40)])
  const ex = extractCompositionPage(source, { ...plan, fields: [...plan.fields,
    { kind: 'text', name: 'stock', x: .50, y: .30 }, { kind: 'text', name: 'spec', x: .25, y: .40 }] }, '0')
  expect(ex.records[0]!.values).toEqual({ itemCode: 'A1', unit_price: '$15', stock: '10', spec: 'E26' })
  expect(ex.records[1]!.values).toEqual({ itemCode: '００１２３４', unit_price: '$18', spec: 'IP65' })
})

function extractForAssignment() {
  const source = page([text(25, 'A1'), text(50, '7/9'), text(60, 'left'), text(75, 'right'), image(150, 'img')], { img: Uint8Array.of(10) })
  const sheet = extractCompositionPage(source, { ...plan, fields: [] }, '0')
  const { pattern, section } = inferPageSection([sheet], 'p', 1)
  const [placed] = paginateComposition({ patterns: { p: pattern }, sections: [section] })
  return { sheet, placed: placed! }
}

it('assigns exact IDs in logical rather than paint order and keeps independent source data', () => {
  const { sheet, placed } = extractForAssignment()
  const cells = compositionCells(sheet, placed)
  expect(cells[0]!.marks[1]).toEqual([1, 500, 650, 100, 100, '7/9'])
  expect(cells[1]!.marks[0]).toEqual([0, 500, 300, 400, 400, null])
  bindCompositionCells(sheet, placed, [
    { cell: 0, role: 'pageReference', ids: [1] },
    { cell: 0, role: 'label', ids: [3, 2] },
    { cell: 1, role: 'photo', ids: [0] },
  ])
  expect(sheet.records[0]!.values).toEqual({ text: 'A1', pageReference: '7/9', label_2: 'left', label: 'right' })
  expect(sheet.records[1]!.values).toEqual({ photo: 'img' })
  expect(sheet.designs['0_0']!.fields).toEqual({ 0: 'text', 1: 'pageReference', 2: 'label_2', 3: 'label' })
  expect(compositionCells(sheet, placed)).toEqual(cells)
})

it('edits a split value as a single field without shifting a second identifier or adjacent attribute', async () => {
  const { sheet, placed } = extractForAssignment()
  const cells = compositionCells(sheet, placed)
  for (const ids of [[[0]], [[0, 0]], [[0, 5]], [[0, 1], 1]]) {
    expect(compositionBindingIssue(cells, [{ cell: 0, role: 'code', ids }])).toBeDefined()
  }
  expect(compositionBindingIssue(cells, [{ cell: 1, role: 'photo', ids: [[0, 1]] }])).toBeDefined()
  bindCompositionCells(sheet, placed, [{ cell: 0, role: 'code', ids: [[3, 2], 0] }])
  expect(sheet.records[0]!.values).toEqual({ code: 'rightleft', code_2: 'A1', text: '7/9' })
  expect(compositionCells(sheet, placed)).toEqual(cells)
  const project = emptyLayout(200, 100, 1, 2)
  project.assets = [await packAssets({ images: sheet.images, designs: sheet.designs })]
  const items = await compositionFieldElements(project, '0_0')
  expect(items.filter(f => f.item.expression === 'field.code').map(f => [f.item.x, f.item.width])).toEqual([[55, 25]])
  const { pattern, section } = inferPageSection([sheet], 'p', 1)
  project.data = { patterns: { p: pattern }, sections: [section] }
  project.audit = [{ page: 1 }]
  const legacy = saveComposition(project)
  expect(new DataView(await legacy.slice(0, 4).arrayBuffer()).getUint32(0)).toBe(0x54535035)
  const parent = pageLayoutFromComposition(await openComposition(legacy))
  const reopened = await openPageLayout(savePageLayout(parent))
  expect(reopened.layout.version).toBe(3)
  const loaded = await unpackAssets(reopened.assets[0]!)
  const restored = { ...sheet, designs: loaded.designs }
  restored.records[0]!.values.code = '1234e\u0301NEW'
  expect(compositionCells(restored, placed)[0]!.marks.map(m => m[5])).toEqual(['A1', '7/9', 'NEW', '1234e\u0301'])
  restored.records[0]!.values.code = 'AB'
  expect(compositionCells(restored, placed)[0]!.marks.map(m => m[5])).toEqual(['A1', '7/9', '', 'AB'])
})

it('shares extra graphemes and skips empty outlined runs without painting over adjacent content', () => {
  const input = page([text(18, 'ABCDEFG'), { type: 'path', x: 32, y: 60, width: 3, height: 10,
    d: 'M0 0L3 0L3 10Z', compositionText: { value: 'W', size: 10 }, fill: { type: 'linearGradient',
      x1: 0, y1: 0, x2: 1, y2: 1, stops: [{ offset: 0, color: '#000000' }, { offset: 1, color: '#fff000' }] } },
    text(70, 'after'), text(150, 'next')])
  const sheet = extractCompositionPage(input, { ...plan, fields: [] }, '0')
  const { pattern, section } = inferPageSection([sheet], 'p', 1)
  const placed = paginateComposition({ patterns: { p: pattern }, sections: [section] })[0]!
  bindCompositionCells(sheet, placed, [{ cell: 0, role: 'code', ids: [[0, 1]] }])
  sheet.records[0]!.values.code = '1234567890123456'
  expect(compositionCells(sheet, placed)[0]!.marks.map(m => m[5])).toEqual(['12345678901234', '56', 'after'])
  expect(() => compositionPart(placed, sheet, 'body')).toThrow('solid fill')
  sheet.records[0]!.values.code = 'XYZ'
  const result = compositionPart(placed, sheet, 'body')
  expect(JSON.stringify(result.template)).toContain('XYZ')
  expect(JSON.stringify(result.template)).toContain('after')
  expect(JSON.stringify(result.template)).not.toContain('linearGradient')
})

it('rejects invalid, ambiguous and conflicting assignments atomically', () => {
  const { sheet, placed } = extractForAssignment()
  const before = structuredClone(sheet)
  const first = { cell: 0, role: 'code', ids: [0] }
  for (const wrong of [
    { cell: 0, role: 'code', ids: [1] }, { cell: 0, role: 'price', ids: [0] },
    { cell: 0, role: 'photo', ids: [1] }, { cell: 1, role: 'price', ids: [0] },
    { cell: 0, role: 'price', ids: [1, 1] }, { cell: 1, role: 'photo', ids: [1] },
    { cell: 0, role: 'price', ids: [] }, { cell: 2, role: 'price', ids: [1] },
    ...['text', 'image', '__proto__', 'constructor', 'a.b', 'price_2'].map(role => ({ cell: 0, role, ids: [1] })),
  ]) {
    expect(() => bindCompositionCells(sheet, placed, [first, wrong])).toThrow()
    expect(sheet).toEqual(before)
  }
})

it('identifies all conflicting role lists together without combining the answer', () => {
  const { sheet, placed } = extractForAssignment()
  const cells = compositionCells(sheet, placed)
  const answer = [0, 1, 2, 3].map(id => ({ cell: 0, role: id % 2 ? 'price' : 'code', ids: [id] }))
  const issue = compositionBindingIssue(cells, [...answer, { cell: 2, role: 'code', ids: [0] }])
  expect(issue).toContain('0:code, 0:price')
  expect(issue).toContain('Unknown cell 2')
  expect(compositionBindingIssue(cells, [...answer, { cell: 1, role: 'photo', ids: [] }])).toContain('1:photo')
  expect(compositionBindingIssue(cells, [
    { cell: 0, role: 'code', ids: [0, 2] }, { cell: 0, role: 'price', ids: [1, 3] },
  ])).toBeUndefined()
})

it('counts visible image occurrences across cells and preserves local IDs, transparency and contrast', () => {
  const a = encodePngRgba(2, 1, Uint8Array.of(0, 0, 0, 255, 255, 255, 255, 255))
  const b = encodePngRgba(2, 1, Uint8Array.of(0, 0, 0, 0, 255, 255, 255, 255))
  const c = encodePngRgba(1, 1, Uint8Array.of(0, 0, 0, 0))
  const source = page([image(50, 'a'), text(40, 'x'), image(50, 'b'), image(150, 'copy'), image(150, 'b'), image(150, 'c')],
    { a, b, copy: a.slice(), c })
  const sheet = extractCompositionPage(source, { ...plan, fields: [] }, '0')
  expect(compositionImageStats(sheet)).toEqual([
    [0, 0, 2, 2, 1, 0, 127], [0, 2, 2, 2, 1, 1, 0],
    [1, 0, 2, 2, 1, 0, 127], [1, 1, 2, 2, 1, 1, 0], [1, 2, 1, 1, 1, 1, null],
  ])
})

it('starts a report-only layout in selection order and shares repeated file references', async () => {
  const a = { workspace: 'a', path: 'item.report' }
  const book = pageLayoutFromReports([a, { ...a, workspace: 'b' }, a])
  const { layout } = await openPageLayout(savePageLayout(book))
  expect(layout.patterns).toEqual({})
  expect(layout.sections.map(s => s.kind === 'report' && s.reportId)).toEqual(['report1', 'report2', 'report1'])
  expect(() => pageLayoutFromReports([])).toThrow('Empty page layout')
})
