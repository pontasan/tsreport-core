import { expect, it } from 'vitest'
import {
  canSharePatterns, compositionAreas, setCompositionAreas, compositionDefinition, layoutComposition, openPageLayout, packAssets, pageLayoutFromComposition,
  paginateComposition, planPatternSharing, savePageLayout, type PagePattern, type PageRecord, type PageSection,
} from '../../src/node.js'

function pattern(x: number, width = 200): PagePattern {
  return { master: { width: 260, height: 100, columns: 2, rows: 1, margins: { left: x, right: 260 - x - width } },
    keep: 0, repeat: false, spacing: 'compact' }
}

function section(id: string, count: number): PageSection {
  return { pattern: id, furniture: [], records: Array.from({ length: count }, () =>
    ({ design: 'blank', values: { code: 'repeat', price: 2 } })) }
}

function book(width = 200) {
  const patterns = { a: pattern(10), b: pattern(15), c: pattern(40, width), d: pattern(11) }
  const sections = [section('a', 3), section('b', 1), section('c', 2), section('d', 1)]
  sections[1]!.records[0]!.values = { title: 'other' }
  return pageLayoutFromComposition({ data: { patterns, sections }, assets: [], audit: [] })
}

it('retains independent data, duplicate listings and partial pages across non-adjacent uses', async () => {
  const input = book()
  const original = JSON.stringify(input)
  const plan = await planPatternSharing(input, 0)
  expect(plan.matches.map(m => [m.source, m.target, m.pages])).toEqual([['c', 'a', [4]], ['d', 'a', [5]]])
  expect(plan.exclusions).toEqual([{ id: 'b', pages: [3], reason: 'fields' }])
  expect(plan.apply(new Set())).toBe(input)
  const result = plan.apply(new Set(['c']))
  expect(result.datasets).toBe(input.datasets)
  expect(result.assets).toBe(input.assets)
  expect(Object.keys(result.layout.patterns)).toEqual(['a', 'b', 'd'])
  const restored = await openPageLayout(savePageLayout(result))
  const projection = layoutComposition(restored)
  expect(compositionDefinition(projection, 2).items[0]!.x).toBe(40)
  expect(pageLayoutFromComposition(projection, restored).layout).toEqual(restored.layout)
  projection.data.patterns.a!.master.columns = 1
  expect(paginateComposition(projection.data).map(p => p.items.length)).toEqual([1, 1, 1, 1, 1, 1, 1])
  projection.data.sections[2]!.records.push(section('a', 1).records[0]!)
  expect(paginateComposition(projection.data)).toHaveLength(8)
  expect(JSON.stringify(input)).toBe(original)
})

it('compares the complete grid with the representative, with no chain of tolerances', async () => {
  const input = book(198)
  input.layout.patterns.d = pattern(10, 196)
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
  const plan = await planPatternSharing(input, 2)
  expect(plan.matches).toMatchObject([{ source: 'c', target: 'a', difference: 2 }])
  expect(plan.pageCount).toBe(5)
  expect((await planPatternSharing(plan.apply(), 2)).matches).toHaveLength(0)
})

it('keeps side geometry, repeated headings and furniture on their own sheets', async () => {
  const a = pattern(10)
  a.left = pattern(20).master
  a.repeat = true
  const c = pattern(20)
  c.left = pattern(30).master
  c.repeat = true
  function headed(id: string) {
    const part = section(id, 2)
    const heading: PageRecord = { design: 'blank', values: { title: id }, heading: true, repeatDesigns: { 1: 'blank' } }
    part.records.unshift(heading)
    part.furniture = section(id, 2).records
    return part
  }
  const project = pageLayoutFromComposition({ data: { patterns: { a, c }, sections: [headed('a'), headed('c')] }, assets: [], audit: [] })
  const plan = await planPatternSharing(project, 0)
  expect(plan.matches).toHaveLength(1)
  const pages = paginateComposition(layoutComposition(plan.apply()).data)
  expect(pages.map(p => p.items[0]!.x)).toEqual([10, 20, 20, 30])
  expect(pages[3]!.items[0]).toMatchObject({ repeated: true, repeatDesign: 'blank' })
  expect(pages[3]!.furniture).toBe(project.layout.sections[1]!.furniture[1])
  c.left = pattern(35).master
  project.layout.patterns.c = c
  const changed = (await planPatternSharing(project, 0)).apply()
  expect(Object.keys(changed.layout.patterns)).toEqual(['a'])
  expect(paginateComposition(layoutComposition(changed).data)[3]!.items[0]!.x).toBe(35)
})

it.each(['clear', 'split', 'collision', 'overflow', 'clip'])('checks native paint and fixed marks: %s', async kind => {
  const input = book(198)
  const rows = input.datasets.data3 as PageRecord[]
  rows[1]!.design = '0_1'
  const part = input.layout.sections[2]!
  if (part.kind !== 'pattern') throw new Error()
  part.furniture = [{ design: '0_-1', values: {} }]
  function design(index: number, x: number) {
    return { styles: [], fields: {}, paint: { source: '0', indices: [index] },
      elements: [{ type: 'staticText' as const, x, y: 1, width: 5, height: 10, text: 'test' }] }
  }
  const art = kind === 'clip' ? { styles: [], fields: {}, paint: { source: '0', indices: [1, 3] },
    elements: [{ type: 'frame' as const, x: 0, y: 0, width: 5, height: 15, clip: true, elements: design(3, -2).elements }] }
    : design(1, kind === 'overflow' ? 98 : 0)
  input.assets = [await packAssets({ designs: { '0_1': art,
    '0_-1': design(kind === 'split' ? 1 : 2, kind === 'collision' ? 144 : 1) }, images: {} })]
  input.audit = [{}]
  const plan = await planPatternSharing(input, 3)
  expect(plan.matches.some(m => m.source === 'c')).toBe(kind === 'clear' || kind === 'clip')
  if (kind !== 'clear' && kind !== 'clip') expect(plan.exclusions).toContainEqual({ id: 'c', pages: [4], reason: 'artwork' })
})

it('does not unify a frozen layout, a flowing section or different pagination policies', async () => {
  const input = book()
  input.layout.patterns.c!.spacing = 'holes'
  input.layout.patterns.d!.keep = 1
  expect((await planPatternSharing(input)).matches).toHaveLength(0)
  const part = input.layout.sections[1]!
  if (part.kind === 'pattern') part.start = 'after'
  expect(canSharePatterns(input)).toBe(false)
  await expect(planPatternSharing(input)).rejects.toThrow('independent')
  const frozen = book()
  frozen.layout.snapshot = { images: {}, subreports: {}, reports: {} }
  expect(canSharePatterns(frozen)).toBe(false)
})

it('aborts planning without applying a partial result', async () => {
  const controller = new AbortController()
  const input = book()
  await expect(planPatternSharing(input, 3, controller.signal, () => controller.abort())).rejects.toMatchObject({ name: 'AbortError' })
  expect(Object.keys(input.layout.patterns)).toHaveLength(4)
  await expect(planPatternSharing(input, -1)).rejects.toThrow('tolerance')
})

it('allows optional fields on repeated designs but keeps unrelated fields separate', async () => {
  const input = book()
  const rows = input.datasets.data3 as PageRecord[]
  rows[0]!.values.note = 'optional'
  expect((await planPatternSharing(input)).matches.map(m => m.source)).toContain('c')
  rows[0]!.values.price = 'different type'
  delete rows[1]!.values.price
  expect((await planPatternSharing(input)).matches.map(m => m.source)).not.toContain('c')
})

it('shares two typed detail roles across different optional fields and keeps both datasets editable', async () => {
  const input = book()
  for (const row of input.datasets.data1 as PageRecord[]) row.values.note = 'memo'
  for (const row of input.datasets.data3 as PageRecord[]) row.values.stock = 5
  const plan = await planPatternSharing(input, 0)
  expect(plan.matches).toContainEqual({ source: 'c', target: 'a', difference: 0, pages: [4], targetPages: [1, 2] })
  const result = await openPageLayout(savePageLayout(plan.apply()))
  const { data } = layoutComposition(result)
  data.patterns.a!.master.columns = 1
  const pages = paginateComposition(data)
  expect(pages[0]!.items[0]!.record.values.note).toBe('memo')
  expect(pages[4]!.items[0]!.record.values.stock).toBe(5)
  expect(pages[5]!.items[0]!.record.values.stock).toBe(5)
  for (const row of input.datasets.data3 as PageRecord[]) row.values.price = '5'
  expect((await planPatternSharing(input)).matches.some(m => m.source === 'c')).toBe(false)
})

it('does not count generic artwork or heading names as two corroborating detail roles', async () => {
  const input = book()
  for (const row of input.datasets.data1 as PageRecord[]) row.values = { image: 'a', text: 'b', note: 'c' }
  for (const row of input.datasets.data3 as PageRecord[]) row.values = { image: 'a', text: 'b', title: 'd' }
  expect((await planPatternSharing(input)).matches).toHaveLength(0)
})

it('compares physical track boundaries including empty tracks and both facing masters', async () => {
  const a = pattern(5)
  const b = pattern(15)
  for (const p of [a, b]) {
    p.master.rows = 3
    p.master.rowGap = 5
    p.master.rowWeights = p === a ? [1, 2, 3] : [10, 20, 30]
  }
  b.master.columnWeights = [2, 2]
  const input = pageLayoutFromComposition({ data: { patterns: { a, b }, sections: [section('a', 1), section('b', 1)] },
    assets: [], audit: [] })
  expect((await planPatternSharing(input, 0)).matches[0]?.difference).toBe(0)
  input.layout.patterns.b!.right = { ...b.master, rowWeights: [10, 21, 29] }
  expect((await planPatternSharing(input, 1)).matches).toHaveLength(0)
  expect((await planPatternSharing(input, 1.5)).matches[0]?.difference).toBeCloseTo(1.5)
})

it.each(['', '_2'])('does not infer compatibility from a subset of generic fields %s', async suffix => {
  const input = book()
  const values = { ['image' + suffix]: 'a', ['text' + suffix]: 'b' }
  for (const row of input.datasets.data1 as PageRecord[]) row.values = values
  for (const row of input.datasets.data3 as PageRecord[]) row.values = { ...values, note: 'memo' }
  expect((await planPatternSharing(input)).matches).toHaveLength(0)
})

it('checks the optional types of all sections sharing one representative', async () => {
  const input = book()
  for (const row of input.datasets.data3 as PageRecord[]) row.values.extra = 1
  for (const row of input.datasets.data4 as PageRecord[]) row.values.extra = 'other'
  expect((await planPatternSharing(input)).matches.map(m => m.source)).toEqual(['c'])
})

it('compares unambiguous optional spellings without remapping imported values', async () => {
  const input = book()
  for (const row of input.datasets.data1 as PageRecord[]) {
    row.design = '0_0'
    row.values = { sku: 'AB', amount: '5', product_specs: 'size', leftNote: 'A' }
  }
  for (const row of input.datasets.data3 as PageRecord[]) {
    row.design = '3_0'
    row.values = { sku: 'CD', amount: '6', specification: 'weight', rightNote: 'B' }
  }
  const plan = await planPatternSharing(input, 0)
  expect(plan.matches.map(m => m.source)).toEqual(['c'])
  expect(plan.apply().datasets).toBe(input.datasets)
  expect((input.datasets.data3 as PageRecord[])[0]!.values).toEqual({ sku: 'CD', amount: '6', specification: 'weight', rightNote: 'B' })
  for (const row of input.datasets.data3 as PageRecord[]) row.values.specification = 3
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
  for (const row of input.datasets.data3 as PageRecord[]) {
    row.values.specification = 'weight'
    row.values.specs = 'details'
    delete row.values.rightNote
  }
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
})

it('requires literal detail names even when multiple inferred names have equivalent spelling', async () => {
  const input = book()
  for (const row of input.datasets.data1 as PageRecord[]) {
    row.design = '0_0'
    row.values = { productImage: 'p', product_code: 'A1', price: '1' }
  }
  for (const row of input.datasets.data3 as PageRecord[]) {
    row.design = '3_0'
    row.values = { product_image: 'q', code: 'A2', price: '2' }
  }
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
})

it('does not conflate arbitrary fields by removing underscores', async () => {
  const input = book()
  for (const row of input.datasets.data1 as PageRecord[]) {
    row.design = '0_0'
    row.values = { sku: 'AB', amount: '5', a_bc: 'X', leftNote: 'A' }
  }
  for (const row of input.datasets.data3 as PageRecord[]) {
    row.design = '3_0'
    row.values = { sku: 'CD', amount: '6', ab_c: 'Y', rightNote: 'B' }
  }
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
})

const fit = { tolerance: 0, sizeTolerance: 20 }

function importedGrid(widths: number[]) {
  const patterns: Record<string, PagePattern> = {}
  const sections = widths.map((width, i) => {
    const id = 'p' + i
    patterns[id] = pattern(10, width)
    const part = section(id, 2)
    for (const [j, row] of part.records.entries()) row.design = i + '_' + j
    return part
  })
  return pageLayoutFromComposition({ data: { patterns, sections }, assets: [], audit: [] })
}

it('retains the original rectangle through save, edits, and a second planning pass', async () => {
  const input = importedGrid([200, 180, 220])
  expect((await planPatternSharing(input, 0)).matches).toHaveLength(0)
  const strict = await planPatternSharing(input, { tolerance: 0, sizeTolerance: 0 })
  expect(strict.matches).toHaveLength(0)
  const plan = await planPatternSharing(input, fit)
  expect(plan.matches).toHaveLength(1)
  expect(plan.matches[0]).toMatchObject({ source: 'p1', target: 'p0', difference: 0 })
  expect(plan.matches[0]!.sizeDifference).toBeCloseTo(100 / 9)
  const file = savePageLayout(plan.apply())
  expect(new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0)).toBe(0x54535034)
  const restored = await openPageLayout(file)
  expect((await planPatternSharing(restored, fit)).matches).toHaveLength(0)
  const project = layoutComposition(restored)
  expect(compositionDefinition(project, 1).items[1]).toMatchObject({ x: 100, width: 90 })
  const areas = setCompositionAreas(project, 'p0', compositionAreas(project, 'p0'))
  expect(paginateComposition(areas.data).map(p => p.items[0]!.width)).toEqual([100, 90, 110])
  const { data } = project
  expect(paginateComposition(data).map(p => p.items[0]!.width)).toEqual([100, 90, 110])
  data.patterns.p0!.master.columns = 1
  expect(paginateComposition(data).map(p => p.items[0]!.width)).toEqual([200, 200, 180, 180, 110])
})

it('fits each facing master independently and verifies all grid boundaries', async () => {
  const input = importedGrid([180, 210])
  const { p0, p1 } = input.layout.patterns
  p0!.left = pattern(15, 200).master
  p1!.left = pattern(25, 190).master
  p1!.left.margins!.bottom = 10
  const plan = await planPatternSharing(input, fit)
  expect(plan.matches).toHaveLength(1)
  const project = layoutComposition(plan.apply())
  expect(compositionDefinition(project, 1).items[1]).toMatchObject({ x: 115, width: 105, height: 100 })
  expect(paginateComposition(project.data)[1]!.items[1]).toMatchObject({ x: 120, width: 95, height: 90 })
  expect(() => setCompositionAreas(project, 'p0', compositionAreas(project, 'p0'))).toThrow('both faces')
  p1!.left.columnWeights = [1, 2]
  expect((await planPatternSharing(input, fit)).matches).toHaveLength(0)
  await expect(planPatternSharing(input, { tolerance: 0, sizeTolerance: NaN })).rejects.toThrow('size tolerance')
})

it('requires repeated named imported records and protects optional types across saved sections', async () => {
  const input = importedGrid([180, 190, 200])
  const rows = input.datasets.data2 as PageRecord[]
  for (const row of rows) row.values.flag = 42
  for (const row of input.datasets.data3 as PageRecord[]) row.values.flag = 'no'
  const plan = await planPatternSharing(input, fit)
  expect(plan.matches.map(m => m.source)).toEqual(['p1'])
  expect((await planPatternSharing(plan.apply(), fit)).matches).toHaveLength(0)
  for (const row of rows) row.values = { text: 'x', image: 'a' }
  for (const row of input.datasets.data1 as PageRecord[]) row.values = { text: 'y', image: 'b' }
  expect((await planPatternSharing(input, fit)).matches).toHaveLength(0)
})

it('never resizes the printable area of a handwritten or single-record section', async () => {
  const input = importedGrid([200, 180])
  const rows = input.datasets.data2 as PageRecord[]
  rows[0]!.design = 'blank'
  expect((await planPatternSharing(input, fit)).matches).toHaveLength(0)
  rows.shift()
  expect((await planPatternSharing(input, fit)).matches).toHaveLength(0)
})

it('still evaluates small physical moves when unequal weights cannot preserve every edge', async () => {
  const input = importedGrid([200, 199])
  input.layout.patterns.p1!.master.columnWeights = [100, 99]
  const assets = await packAssets({ images: {}, designs: {
    '1_0': { elements: [], styles: [], fields: {}, paint: { source: '1', indices: [] } },
    '1_1': { elements: [], styles: [], fields: {}, paint: { source: '1', indices: [] } },
  } })
  input.assets = [await packAssets({ designs: {}, images: {} }), assets]
  input.audit = [{}, {}]
  expect((await planPatternSharing(input, fit)).matches).toHaveLength(0)
  const review = await planPatternSharing(input, { ...fit, tolerance: 1 })
  expect(review.matches).toMatchObject([{ source: 'p1', target: 'p0', difference: 1 }])
  expect(review.matches[0]!.sizeDifference).toBeUndefined()
})
