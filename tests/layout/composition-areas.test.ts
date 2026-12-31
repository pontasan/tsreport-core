import { describe, expect, it } from 'vitest'
import {
  bindCompositionCells, compositionDefinition, materializeComposition, compositionFieldElements, areaDataSource, bindLayoutRows, compositionAreas, composeProject, emptyLayout, extractCompositionPage,
  openComposition, openReportDocument, packAssets, paginateComposition, placementPreview, regroupCompositionPage,
  saveComposition, setCompositionAreas, validateComposition,
  type CompositionArea, type ImportedPage, type PageAnalysis,
} from '../../src/node.js'

const blank = { design: 'blank', values: {} }
function rows(count: number) {
  return Array.from({ length: count }, (_, i) => ({ label: String(i + 1) }))
}
function frames(): CompositionArea[] {
  return [
    { id: 'A', x: 10, y: 20, width: 480, height: 60, rows: 1, columns: 4, source: { type: 'main' } },
    { id: 'B', x: 10, y: 80, width: 480, height: 80, rows: 1, columns: 3, source: { type: 'continue', from: 'A' } },
  ]
}
function layout(areas = frames()) {
  return setCompositionAreas(emptyLayout(500, 240, 4, 2), 'pattern1', areas)
}
function detail(text: string) {
  return openReportDocument(JSON.stringify({
    name: 'item', pageSettings: { size: 'custom', width: 120, height: 60, orientation: 'landscape',
      marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 },
    bands: [{ id: 'row', type: 'detail', height: 20, elements: [
      { id: 'label', kind: 'textField', expression: "'" + text + "' + field.label", x: 0, y: 0, width: 110, height: 18 },
    ] }],
  }))
}

describe('Composition areas', () => {
  it('reflows one list over different grids, using actual placements and the physical folio', async () => {
    const project = layout(frames().reverse())
    expect(paginateComposition(project.data)).toHaveLength(0)
    expect(validateComposition(project)[0]!.items).toHaveLength(7)
    expect(placementPreview(project).data).not.toBe(project.data)
    const next = await bindLayoutRows(project, 0, rows(100), blank, 'B')
    const pages = paginateComposition(next.data, 6)
    expect(pages).toHaveLength(15)
    expect(pages.flatMap(p => p.items.map(i => i.record.values))).toEqual(rows(100))
    expect(pages[0]!.items[3]).toMatchObject({ area: 'A', x: 370, width: 120, y: 20 })
    expect(pages[0]!.items[6]).toMatchObject({ area: 'B', x: 330, width: 160, y: 80 })
    expect(pages[1]!).toMatchObject({ number: 7, sectionIndex: 0 })
    const records = next.data.sections[0]!.records
    records[0]!.placement = { columnSpan: 2 }
    records[4]!.placement = { breakBefore: 'verso' }
    const after = paginateComposition(next.data, 6)
    expect(after[0]!.items[3]!.record).toBe(records[3])
    expect(after[0]!.items[3]!.area).toBe('B')
    expect(after[1]!.items).toEqual([])
    expect(after[2]!.items[0]!.record).toBe(records[4])
    expect(after[2]!.items[0]!.area).toBe('A')
  })

  it('persists distinct editable patterns and renders the correct data after rebinding', async () => {
    const project = layout()
    project.templates = { pattern1: { areas: { A: { detail: detail('first') }, B: { detail: detail('second') } } } }
    const restored = await openComposition(saveComposition(await bindLayoutRows(project, 0, rows(8), blank)))
    const doc = await composeProject(restored, 'body')
    expect(doc.pages).toHaveLength(2)
    expect(JSON.stringify(doc.pages[0])).toContain('first4')
    expect(JSON.stringify(doc.pages[0])).toContain('second5')
    expect(JSON.stringify(doc.pages[1])).toContain('first8')
    const changed = await bindLayoutRows(restored, 0, { rows: rows(3) }, blank, 'B')
    expect((await composeProject(changed, 'body')).pages).toHaveLength(1)
    expect(restored.data.sections[0]!.records).toHaveLength(8)
  })

  it('keeps independent lists separate and synchronizes references on their source page', async () => {
    const areas = frames()
    areas[1]!.source = { type: 'independent' }
    areas.push({ ...areas[0]!, id: 'C', y: 160, source: { type: 'same', from: 'A' } })
    const first = await bindLayoutRows(layout(areas), 0, rows(5), blank)
    const next = await bindLayoutRows(first, 0, rows(10), blank, 'B')
    const restored = await openComposition(saveComposition(next))
    const pages = paginateComposition(restored.data)
    expect(pages).toHaveLength(4)
    expect(pages[1]!.items.find(i => i.area === 'C')!.record.values).toBe(restored.data.sections[0]!.records[4]!.values)
    expect(pages[3]!.items.map(i => i.area)).toEqual(['B'])
    await expect(bindLayoutRows(restored, 0, rows(1), blank, 'C')).rejects.toThrow('source area')
    areas[2]!.columns = 3
    await expect(bindLayoutRows(layout(areas), 0, rows(4), blank)).rejects.toThrow('do not fit')
  })

  it('carries nested rows across areas and pages in parent order without changing the parent list', async () => {
    const areas = frames()
    areas[1]!.source = { type: 'children', field: 'parts', from: 'A' }
    areas.push({ ...areas[0]!, id: 'C', columns: 1, y: 160, source: { type: 'continue', from: 'B' } })
    const project = layout(areas)
    const data = [rows(6), [], [{ label: 'next' }], [], rows(2)].map(parts => ({ parts }))
    const next = await bindLayoutRows(project, 0, data, blank)
    const pages = paginateComposition(next.data)
    expect(pages).toHaveLength(3)
    expect(pages.flatMap(p => p.items.filter(i => i.area !== 'A').map(i => i.record.values))).toEqual(data.flatMap(d => d.parts))
    expect(areaDataSource(next.data, 0, 'C').id).toBe('B')
    await expect(bindLayoutRows(project, 0, rows(1), blank)).rejects.toThrow('child rows')
  })

  it('rejects invalid connections, overlapping areas and unassigned data', () => {
    const [a, b] = frames() as [CompositionArea, CompositionArea]
    expect(() => layout([a, { ...b, y: 79 }])).toThrow('Overlapping')
    expect(() => layout([a, { ...b, x: 40 }])).toThrow('outside')
    expect(() => layout([a, { ...b, source: { type: 'same', from: 'D' } }])).toThrow('Unknown')
    expect(() => layout([a, { ...b, source: { type: 'continue', from: 'B' } }])).toThrow('Circular')
    expect(() => layout([a, b, { ...b, id: 'C', y: 160 }])).toThrow('Multiple')
    const project = layout()
    project.data.sections[0]!.areaRecords = { B: [blank] }
    expect(() => validateComposition(project)).toThrow('Unassigned')
  })

  it('regroups a formerly empty cell into the last product while retaining the page artwork', async () => {
    const input = { width: 480, height: 120, styles: [], images: {}, elements: [5, 125, 245, 365, 5, 165, 325, 425].map((x, i) =>
      ({ type: 'staticText', x, y: i < 4 ? 10 : 70, width: 40, height: 16, text: 'item' + i })) } as ImportedPage
    const analysis: PageAnalysis = { left: 0, top: 0, pitchX: 120, pitchY: 60, columns: 4, rows: 2, slots: 'PPPPPPP.', order: 'row', fields: [] }
    const source = extractCompositionPage(input, analysis, '0')
    const project = emptyLayout(480, 120, 4, 2)
    project.assets = [await packAssets({ designs: source.designs, images: source.images })]
    project.audit = [analysis]
    project.data.sections[0] = { pattern: 'pattern1', records: source.records, furniture: [source.furniture] }
    const a = { ...compositionAreas(project, 'pattern1')[0]!, rows: 1, height: 60 }
    const areas: CompositionArea[] = [a, { ...a, id: 'B', y: 60, columns: 3, source: { type: 'continue', from: 'A' } }]
    const next = await regroupCompositionPage(project, 0, areas, analysis)
    expect(Object.values(next.data.sections[0]!.records[6]!.values)).toEqual(['item6', 'item7'])
    expect(Object.values(source.furniture.values)).toEqual(['item7'])
    expect((await composeProject(next, 'body')).pages).toEqual((await composeProject(project, 'body')).pages)
    source.records[0]!.values.text = 'edited'
    await expect(regroupCompositionPage(project, 0, areas, analysis)).rejects.toThrow('Modified')
  })
})

describe('Linked area invariants', () => {
  it('references all records of the source list, including its continuation, skipping headings for children', () => {
    const areas = frames()
    areas[0]!.columns = 1
    areas[0]!.rows = 3
    areas.push({ ...areas[1]!, id: 'C', y: 160, height: 40, columns: 6, source: { type: 'same', from: 'B' } })
    areas.push({ ...areas[1]!, id: 'D', y: 200, height: 40, columns: 5, source: { type: 'children', from: 'A', field: 'parts' } })
    const project = layout(areas)
    project.data.patterns.pattern1!.keep = 1
    project.data.sections[0]!.records = [{ ...blank, heading: true },
      ...rows(5).map(r => ({ design: 'blank', values: { ...r, parts: [r] } }))]
    const [page] = paginateComposition(project.data)
    expect(page!.items.filter(i => i.area === 'C')).toHaveLength(6)
    expect(page!.items.filter(i => i.area === 'D').map(i => i.record.values)).toEqual(rows(5))
  })

  it('resizes existing full-height detail bands on conversion and subsequent splits', async () => {
    const source = emptyLayout(120, 60, 1, 1)
    const item = detail('bound')
    item.bands.find(b => b.type === 'detail')!.height = 60
    source.templates = { pattern1: { detail: item } }
    const first = { ...compositionAreas(source, 'pattern1')[0]!, height: 30 }
    const next = setCompositionAreas(source, 'pattern1', [first,
      { ...first, id: 'B', y: 30, source: { type: 'continue', from: 'A' } }])
    const doc = await composeProject(await bindLayoutRows(next, 0, rows(2), blank), 'body')
    expect(doc.pages).toHaveLength(1)
    expect(JSON.stringify(doc.pages[0])).toContain('bound2')
    expect(item.bands.find(b => b.type === 'detail')!.height).toBe(60)
    expect(next.templates!.pattern1!.areas!.B!.detail!.bands.find(b => b.type === 'detail')!.height).toBe(30)
  })

  it('keeps the assigned order when merging cells and gives each unassigned element its own key', async () => {
    const input = { width: 200, height: 100, styles: [], images: {}, elements: [5, 35, 65, 105, 135].map((x, i) =>
      ({ type: 'staticText', x, y: 10, width: 24, height: 16, text: String(i) })) } as ImportedPage
    const analysis: PageAnalysis = { left: 0, top: 0, pitchX: 100, pitchY: 100, columns: 2, rows: 1,
      slots: 'PP', order: 'row', fields: [] }
    const source = extractCompositionPage(input, analysis, '0')
    const project = emptyLayout(200, 100, 2, 1)
    project.data.sections[0] = { pattern: 'pattern1', records: source.records, furniture: [source.furniture] }
    bindCompositionCells(source, paginateComposition(project.data)[0]!, [
      { cell: 0, role: 'code', ids: [1, 0] }, { cell: 1, role: 'code', ids: [0] },
    ])
    expect(source.records[0]!.values).toEqual({ code: '1', code_2: '0', text: '2' })
    project.assets = [await packAssets({ designs: source.designs, images: source.images })]
    project.audit = [analysis]
    const areas = [{ ...compositionAreas(project, 'pattern1')[0]!, columns: 1 }]
    const conditional = structuredClone(project)
    conditional.data.sections[0]!.rules = { sort: { field: 'code' } }
    await expect(regroupCompositionPage(conditional, 0, areas, analysis)).rejects.toThrow('unmodified')
    const merged = await regroupCompositionPage(project, 0, areas, analysis)
    expect(merged.data.sections[0]!.records[0]!.values).toEqual({ code: '1', code_2: '0', code_3: '3', text: '2', text_2: '4' })
    expect((await composeProject(merged, 'body')).pages).toEqual((await composeProject(project, 'body')).pages)
  })

  it('extracts every new cell when changing the number of products in either direction', async () => {
    const input = { width: 300, height: 100, styles: [], images: {}, elements: [10, 115, 220].map((x, i) =>
      ({ type: 'staticText', x, y: 10, width: 40, height: 16, text: 'product' + i })) } as ImportedPage
    for (const [columns, count] of [[2, 3], [3, 2]] as const) {
      const analysis: PageAnalysis = { left: 0, top: 0, pitchX: 300 / columns, pitchY: 100, columns, rows: 1,
        slots: 'P'.repeat(columns), order: 'row', fields: [] }
      const source = extractCompositionPage(input, analysis, '0')
      const project = emptyLayout(300, 100, columns, 1)
      project.assets = [await packAssets({ designs: source.designs, images: source.images })]
      project.audit = [analysis]
      project.data.sections[0] = { pattern: 'pattern1', records: source.records, furniture: [source.furniture] }
      const areas = [{ ...compositionAreas(project, 'pattern1')[0]!, columns: count }]
      const next = await regroupCompositionPage(project, 0, areas, analysis)
      expect(next.data.sections[0]!.records).toHaveLength(count)
      expect(next.data.sections[0]!.furniture[0]!.values).toEqual({})
      expect((await composeProject(next, 'body')).pages).toEqual((await composeProject(project, 'body')).pages)
    }
  })
})

it('uses one saved field definition for ten products over two sheets', async () => {
  const original = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(10), blank)
  const shared = detail('price')
  original.templates = { pattern1: { detail: shared } }
  const before = await composeProject(original, 'body')
  shared.bands.find(b => b.type === 'detail')!.elements[0]!.x += 9
  const restored = await openComposition(saveComposition(original))
  const after = await composeProject(restored, 'body')
  expect(after.pages).toHaveLength(2)
  expect(Object.keys(restored.templates!)).toEqual(['pattern1'])
  function positions(value: unknown) {
    const labels: [string, number][] = []
    JSON.stringify(value, (key, node) => {
      if (node && typeof node.text === 'string' && node.text.startsWith('price')) labels.push([node.text, node.x])
      return node
    })
    return labels
  }
  const old = positions(before.pages)
  expect(old).toHaveLength(10)
  expect(positions(after.pages)).toEqual(old.map(([label, x]) => [label, x + 9]))
})

describe('Starting a pattern after the last occupied row', () => {
  async function series(count: number, gap: number) {
    const project = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(count), blank)
    project.data.patterns.next = { ...project.data.patterns.pattern1!, master: { width: 480, height: 120, rows: 3, columns: 3 } }
    project.data.sections.push({ pattern: 'next', start: 'after', gap, records: rows(5).map(values => ({ ...blank, values })), furniture: [] })
    return project
  }

  it('starts a three-column pattern below the last two of ten products and references the same pattern after a break', async () => {
    const project = await series(10, 8)
    const pages = paginateComposition(project.data)
    expect(pages.map(p => p.items.length)).toEqual([8, 5, 2])
    expect(pages[1]!.items[2]).toMatchObject({ sectionIndex: 1, pattern: 'next', x: 0, y: 68, width: 160, height: 40 })
    expect(pages[2]!.pattern).toBe('next')
    expect(pages[2]!.items[0]).toMatchObject({ x: 0, y: 0 })
    const second = detail('other')
    second.pageSettings.height = 40
    project.templates = { pattern1: { detail: detail('first') }, next: { detail: second } }
    const saved = await openComposition(saveComposition(project))
    const doc = await composeProject(saved, 'body')
    expect(JSON.stringify(doc.pages[1])).toContain('first10')
    expect(JSON.stringify(doc.pages[1])).toContain('other1')
    expect(JSON.stringify(doc.pages[2])).toContain('other4')
    const changed = await bindLayoutRows(saved, 0, rows(8), blank)
    expect(paginateComposition(changed.data).map(p => p.items.length)).toEqual([8, 5])
  })

  it('keeps the next heading with its first detail and preserves full row height', async () => {
    const project = await series(10, 0)
    const next = project.data.patterns.next!
    next.keep = 1
    const section = project.data.sections[1]!
    section.records.unshift({ ...blank, heading: true, placement: { columnSpan: 'all' } })
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 2, 6])
    next.keep = 0
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 2, 6])
    section.records.shift()
    section.gap = 20
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 5, 2])
    section.gap = 21
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 2, 5])
    section.gap = 0
    section.start = 'page'
    expect(paginateComposition(project.data)).toHaveLength(3)
    expect(paginateComposition(project.data)[1]!.items).toHaveLength(2)
  })

  it('flows into the remaining space across multiple area definitions and starts a separate sheet for another paper size', async () => {
    const project = await series(10, 0)
    const pattern = project.data.patterns.next!
    pattern.areas = frames().map((a, i) => ({ ...a, y: i * 60, height: 60, x: 0 }))
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 6, 1])
    pattern.master.width = 600
    expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([8, 2, 5])
  })
})

it('requires only source fields still drawn, including a different replacement set on a continued area', async () => {
  const project = layout()
  project.assets = [await packAssets({ images: {}, designs: { '0_0': { styles: [], fields: { '0': 'price' },
    elements: [{ type: 'staticText', text: '1', x: 0, y: 0, width: 20, height: 10 }] } } })]
  const prototype = { design: '0_0', values: {} }
  project.templates = { pattern1: { areas: { A: { replaced: { detail: ['price'] } } } } }
  await expect(bindLayoutRows(project, 0, [{ price: 15 }, {}], prototype)).resolves.toBeDefined()
  await expect(bindLayoutRows(project, 0, rows(5), prototype)).rejects.toThrow('price')
  const bound = await bindLayoutRows(project, 0, [...rows(4), { price: 'original' }], prototype)
  expect(JSON.stringify((await composeProject(bound, 'body')).pages)).toContain('original')
})

it('keeps inherited text properties and cropped or reflected source images editable', async () => {
  const project = emptyLayout(120, 80, 1, 1)
  project.assets = [await packAssets({ images: {}, designs: { '0_0': {
    styles: [{ name: 'base', fontSize: 9, forecolor: '#135791' }, { name: 'child', parentStyle: 'base' }],
    fields: { '0': 'label', '1': 'image', '2': 'mirror' },
    elements: [
      { type: 'staticText', style: 'child', text: 'sample', x: 0, y: 0, width: 80, height: 12 },
      { type: 'image', x: 0, y: 15, width: 40, height: 35, source: 'photo', rotation: 90,
        sourceRect: { x: 0.1, y: 0.25, width: 0.8, height: 0.5 } },
      { type: 'image', x: 50, y: 15, width: 40, height: 35, source: 'other', affineTransform: [-40, 0, 0, -35, 90, 50] },
    ],
  } } })]
  const items = await compositionFieldElements(project, '0_0')
  expect(items[0]!.item.style).toMatchObject({ fontSize: 9, forecolor: '#135791' })
  expect(items[1]!.item.style.rotation).toBe(90)
  expect(items[1]!.item.sourceRect).toEqual({ x: 0.1, y: 0.25, width: 0.8, height: 0.5 })
  expect(items[2]!.item).toMatchObject({ x: 50, y: 15, width: 40, height: 35 })
  expect(items[2]!.item.importedPdfRenderState!.imagePlacement!.map(v => v + 0)).toEqual([-1, 0, 0, 1, 1, 0])
})

it('moves both views together when a partial opening sheet has no space for the matching view', async () => {
  const project = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(2), blank)
  const areas = frames().map((a, i) => ({ ...a, y: i * 60, height: 60, x: 0, columns: 4 }))
  areas[1]!.source = { type: 'same', from: 'A' }
  project.data.patterns.next = { ...project.data.patterns.pattern1!, areas }
  project.data.sections.push({ pattern: 'next', start: 'after', records: rows(3).map(values => ({ ...blank, values })), furniture: [] })
  const pages = paginateComposition(project.data)
  expect(pages.map(p => p.items.length)).toEqual([2, 6])
  expect(pages[1]!.items[5]!.record.values).toBe(pages[1]!.items[2]!.record.values)
})

describe('Partial opening sheets', () => {
  async function pair() {
    const project = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(2), blank)
    const areas = frames().map((a, i) => ({ ...a, y: i * 60, height: 60, x: 0, columns: 4 }))
    project.data.patterns.next = { ...project.data.patterns.pattern1!, areas }
    const records = rows(3).map(values => ({ ...blank, values: { ...values, parts: [values] } }))
    project.data.sections.push({ pattern: 'next', start: 'after', records, furniture: [] })
    return { data: project.data, areas }
  }

  it('keeps parents with their children when the lower area cannot start', async () => {
    const { data, areas } = await pair()
    areas[1]!.source = { type: 'children', from: 'A', field: 'parts' }
    expect(paginateComposition(data).map(p => p.items.length)).toEqual([2, 6])
  })

  it('does not start a list in the continuation when the first area cannot start', async () => {
    const { data, areas } = await pair()
    areas[0]!.y = 60
    areas[1]!.y = 0
    const pages = paginateComposition(data)
    expect(pages.map(p => p.items.length)).toEqual([2, 3])
    expect(pages[1]!.items[0]!.area).toBe('A')
  })

  it('numbers heading artwork from the first occupied sheet when sharing is impossible', async () => {
    const { data } = await pair()
    const next = data.patterns.next!
    delete next.areas
    next.master = { width: 480, height: 120, rows: 2, columns: 2 }
    next.repeat = true
    next.keep = 1
    const section = data.sections[1]!
    section.records.unshift({ ...blank, heading: true, repeatDesigns: { 1: 'second' }, placement: { columnSpan: 'all' } })
    const pages = paginateComposition(data)
    expect(pages.map(p => p.items.length)).toEqual([2, 3, 2])
    expect(pages[2]!.items[0]!.repeatDesign).toBe('second')
  })
})

describe('Definition sheets', () => {
  it('shows one independent sample per section across rebinding and mixed output pages', async () => {
    const empty = emptyLayout(480, 120, 4, 2)
    expect(compositionDefinition(empty, 0).items).toHaveLength(8)
    expect(empty.data.sections[0]!.records).toHaveLength(0)
    const book = await bindLayoutRows(empty, 0, rows(10), blank)
    book.data.patterns.next = { ...book.data.patterns.pattern1!, master: { width: 480, height: 120, columns: 3, rows: 3 } }
    book.data.sections.push({ pattern: 'next', start: 'after', gap: 8, records: rows(9).map(values => ({ ...blank, values })), furniture: [] })
    for (const count of [10, 1, 100]) {
      const changed = await bindLayoutRows(book, 0, rows(count), blank)
      const first = compositionDefinition(changed, 0)
      const second = compositionDefinition(changed, 1)
      expect(first.items.length).toBe(Math.min(count, 8))
      expect(first.items[0]!.record).toBe(changed.data.sections[0]!.records[0])
      expect(second).toMatchObject({ sectionIndex: 1, number: 2 })
      expect(second.items).toHaveLength(9)
      expect(second.items[0]!.y).toBe(0)
      expect(second.items[8]!.record.values.label).toBe('9')
      expect(paginateComposition(changed.data)).toHaveLength(Math.ceil(count / 8) + 1)
    }
    expect(paginateComposition(book.data).map(page => page.items.length)).toEqual([8, 5, 6])
  })

  it('loads the selected definition artwork independently of the output page number', async () => {
    const book = await bindLayoutRows(emptyLayout(120, 50, 1, 1), 0, rows(3), blank)
    const original = { design: '1_cell', values: {} }
    book.data.sections.push({ pattern: 'pattern1', records: [original], furniture: [] })
    book.assets = [new Blob(['unselected']), await packAssets({ designs: { '1_cell': { styles: [], fields: {}, elements: [] } }, images: {} })]
    const sheet = compositionDefinition(book, 1)
    expect(sheet.items[0]!.record).toBe(original)
    expect(Object.keys((await materializeComposition(book, book.data, sheet)).designs)).toEqual(['blank', '1_cell'])
    expect(() => compositionDefinition(book, 2)).toThrow('section')
  })
})

it('applies the opening heading constraint only in the shared space', async () => {
  const project = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(2), blank)
  const next = { ...project.data.patterns.pattern1!, master: { width: 480, height: 120, rows: 1, columns: 1 } }
  project.data.patterns.next = next
  project.data.sections.push({ pattern: 'next', start: 'after', furniture: [], records: [{ ...blank, heading: true }, blank] })
  expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([2, 1, 1])
  next.master.rows = 2
  expect(paginateComposition(project.data).map(p => p.items.length)).toEqual([2, 2])
})
