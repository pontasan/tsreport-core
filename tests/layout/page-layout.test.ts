import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  freezeLayout, setLayoutPatternFrame, layoutPatternLimits, layoutPatternFrame, compositionDefinition, validateComposition, paginateComposition, composeLayoutBook, compositionAreas, setCompositionAreas, pageLayoutParts, bindLayoutReport, bindLayoutRows, composePageLayout, emptyLayout, insertLayoutPattern, insertLayoutReport, layoutComposition,
  measureLayoutReports, paginateLayout, preparePageLayout, renderLayoutPart, moveLayoutSection, openPageLayout, openReportDocument, pageLayoutFromComposition, removeLayoutReport,
  resolveLayoutReports, saveComposition, savePageLayout, validatePageLayout,
} from '../../src/node.js'

const blank = { design: 'blank', values: {} }
function rows(count: number) {
  return Array.from({ length: count }, (_, i) => ({ label: String(i + 1) }))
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

async function book(count = 10) {
  const project = await bindLayoutRows(emptyLayout(480, 120, 4, 2), 0, rows(count), blank)
  project.templates = { pattern1: { detail: detail('product') } }
  return pageLayoutFromComposition(project)
}

describe('Page layout parent', () => {
  it('keeps reports in logical order after pagination and dataset changes', async () => {
    let project = insertLayoutReport(await book(), 0, detail('intro'), { rows: rows(4) })
    project = insertLayoutReport(project, 2, detail('end'), { rows: rows(1) })
    const first = await composePageLayout(project, 'body')
    const input = await preparePageLayout(project, {})
    const counts = measureLayoutReports(input, () => ({}))
    expect(counts).toEqual({ 0: 2, 2: 1 })
    expect(paginateLayout(input, (_, __, index) => counts[index]!)).toEqual(first.pages)
    const intro = input.sequence[0]!
    if (intro.kind === 'report') expect(renderLayoutPart(intro.input, 0, first.pages.length).pages).toEqual(first.document.pages.slice(0, 2))
    expect(first.pages.map(p => p.kind !== 'legacy' && p.definition)).toEqual([0, 0, 1, 1, 2])
    expect(JSON.stringify(first.document.pages[3])).toContain('product10')
    const restored = await openPageLayout(savePageLayout(project))
    restored.datasets.data1 = { rows: rows(20) }
    const last = await composePageLayout(restored, 'body')
    expect(last.pages.map(p => p.kind)).toEqual(['report', 'report', 'pattern', 'pattern', 'pattern', 'report'])
    expect(JSON.stringify(last.document.pages[4])).toContain('product20')
    expect(JSON.stringify(last.document.pages[5])).toContain('end1')
    expect(last.pages[2]).toMatchObject({ sheet: { number: 3, sectionIndex: 0 } })
  })

  it('shares one editable document across sections, pages and a standalone use', async () => {
    const base = await book()
    const id = base.layout.patterns.pattern1!.reports!.detail!
    base.layout.patterns.other = { ...base.layout.patterns.pattern1!, reports: undefined }
    base.layout.sections.push({ id: 'tail', kind: 'pattern', patternId: 'other', dataKey: 'data1', furniture: [], start: 'after' })
    const linked = bindLayoutReport(base, 'other', undefined, 'detail', id)
    const project = insertLayoutReport(linked, 1, id, { rows: rows(1) })
    const view = layoutComposition(project)
    view.templates!.other!.detail = detail('edited')
    const saved = await openPageLayout(savePageLayout(pageLayoutFromComposition(view, project)))
    expect(Object.keys(saved.layout.reports)).toEqual([id])
    const result = await composePageLayout(saved, 'body')
    expect(result.pages.map(p => p.kind)).toEqual(['pattern', 'pattern', 'report', 'pattern', 'pattern'])
    expect(result.pages[3]).toMatchObject({ definition: 2, sheet: { sectionIndex: 1, number: 4 } })
    for (const page of result.document.pages) expect(JSON.stringify(page)).toContain('edited')
    const moved = moveLayoutSection(saved, 1, 0)
    const joined = await composePageLayout(moved, 'body')
    expect(joined.pages.map(p => p.kind)).toEqual(['report', 'pattern', 'pattern', 'pattern'])
    expect(joined.pages[2]).toMatchObject({ sheet: { sectionIndex: 0 } })
    expect(removeLayoutReport(moved, 0).layout.sections).toHaveLength(2)
    expect(saved.layout.sections[1]!.kind).toBe('report')
  })

  it('migrates indexed resources and a legacy page anchor without rewriting them', async () => {
    const old = layoutComposition(await book())
    old.insertion = { before: 2, file: { workspace: 'a', path: 'opening.report' } }
    const migrated = await openPageLayout(saveComposition(old))
    const resolve = () => ({ template: detail('old'), data: { rows: rows(1) } })
    expect((await composePageLayout(migrated, 'body', undefined, resolve)).pages.map(p => p.kind))
      .toEqual(['pattern', 'legacy', 'pattern'])
    migrated.assets.push(new Blob(['bytes']))
    migrated.audit.push(1)
    const parts = pageLayoutParts(migrated)
    expect(parts[1]).toBe(migrated.assets[0])
    expect(await new Blob(parts).arrayBuffer()).toEqual(await savePageLayout(migrated).arrayBuffer())
    const saved = await openPageLayout(new Blob(parts))
    expect(saved.legacyInsertion).toEqual(old.insertion)
    expect(await saved.assets[0]!.text()).toBe('bytes')
  })

  it('resolves a linked report once per file and preserves its link during pattern edits', async () => {
    const file = { workspace: 'a', path: 'item.report' }
    const project = insertLayoutReport(insertLayoutReport(await book(), 0, file), 2, file)
    const shared = bindLayoutReport(project, 'pattern1', undefined, 'detail', 'report2')
    let calls = 0
    const loaded = await resolveLayoutReports(shared, () => {
      calls++
      return { template: detail('one'), data: { rows: rows(1) } }
    })
    expect(calls).toBe(1)
    const view = layoutComposition(shared, loaded)
    expect(pageLayoutFromComposition(view, shared, loaded).layout.reports.report2).toEqual(file)
    view.templates!.pattern1!.detail = detail('new')
    expect(() => pageLayoutFromComposition(view, shared, loaded)).toThrow('linked report')
    await expect(resolveLayoutReports(project)).rejects.toThrow('resolver')
  })

  it('retains a shared report when splitting and resizing cells independently', async () => {
    const parent = await book()
    const view = layoutComposition(parent)
    const area = { ...compositionAreas(view, 'pattern1')[0]!, columns: 2, rows: 1, height: 45 }
    const split = setCompositionAreas(view, 'pattern1', [area,
      { ...area, id: 'B', columns: 3, y: 45, height: 75, source: { type: 'continue', from: 'A' } }])
    const next = pageLayoutFromComposition(split, parent)
    const ids = next.layout.patterns.pattern1!.reports!.areas!
    expect(ids.A!.detail).toBe('report1')
    expect(ids.B!.detail).toBe('report1')
    expect(next.layout.reports.report1).toBe(parent.layout.reports.report1)
    const result = await composePageLayout(next, 'body')
    expect(result.pages).toHaveLength(2)
    expect(JSON.stringify(result.document.pages[1])).toContain('product10')
    parent.layout.reports.report1 = { workspace: 'a', path: 'external.report' }
    const resolved = { report1: { template: detail('linked'), data: { rows: [] } } }
    const resized = setCompositionAreas(layoutComposition(parent, resolved), 'pattern1', [area])
    expect(pageLayoutFromComposition(resized, parent, resolved).layout.reports.report1).toEqual(parent.layout.reports.report1)
  })

  it('fits one shared full-height band to the actual size of a single grid cell', async () => {
    const project = await book(2)
    const item = detail('tall')
    item.pageSettings.height = 400
    item.bands.find(b => b.type === 'detail')!.height = 400
    project.layout.reports.report1 = item
    const result = await composePageLayout(project, 'body')
    expect(JSON.stringify(result.document.pages[0])).toContain('tall2')
    expect(item.pageSettings.height).toBe(400)
  })

  it('keeps shared rows and placement metadata across projection copies', async () => {
    const project = await book(2)
    project.datasets.data1 = { rows: rows(2), parameters: { title: 'test' } }
    project.layout.sections.push({ ...project.layout.sections[0]!, id: 'other' })
    const copy = structuredClone(layoutComposition(project))
    copy.data.sections[0]!.records[0]!.placement = { columnSpan: 2 }
    const updated = pageLayoutFromComposition(copy, project)
    const view = layoutComposition(await openPageLayout(savePageLayout(updated)))
    expect(view.data.sections[1]!.records[0]!.placement).toEqual({ columnSpan: 2 })
    expect(updated.datasets.data1).toMatchObject({ parameters: { title: 'test' } })
    copy.data.sections[1]!.records[1]!.heading = true
    expect(() => pageLayoutFromComposition(copy, project)).toThrow('Conflicting shared data edits')
  })

  it('isolates same-name images and nested reports from linked workspaces on a shared page', async () => {
    const project = await book(2)
    const pattern = project.layout.patterns.pattern1!
    project.layout.patterns.other = { ...pattern, reports: { detail: 'report2' } }
    project.layout.sections.push({ id: 'tail', kind: 'pattern', patternId: 'other', dataKey: 'data1', furniture: [], start: 'after' })
    project.layout.reports.report1 = { workspace: 'left', path: 'cell.report' }
    project.layout.reports.report2 = { workspace: 'right', path: 'cell.report' }
    const linked = detail('linked')
    linked.bands.find(b => b.type === 'detail')!.elements = [
      { id: 'image', kind: 'image', source: 'logo', x: 0, y: 0, width: 10, height: 10 },
      { id: 'child', kind: 'subreport', templateExpression: "'child'", x: 12, y: 0, width: 90, height: 10 },
    ] as typeof linked.bands[number]['elements']
    const calls = new Set<string>()
    const result = await composePageLayout(project, 'body', undefined, file => ({
      template: linked, data: { rows: [] },
      options: {
        workingDirectory: '/' + file.workspace,
        resources: {
          images: { logo: Uint8Array.of(file.workspace === 'left' ? 1 : 2) },
          imageSizes: { logo: { width: 1, height: 1 } },
        },
        resolveSubreportTemplate(ref, context) {
          calls.add(file.workspace + context.workingDirectory + '/' + ref)
          return { template: { page: { width: 90, height: 10 }, bands: { details: [{ height: 5, elements: [] }] } } }
        },
      },
    }))
    expect(result.pages).toHaveLength(1)
    expect(calls).toEqual(new Set(['left/left/child', 'right/right/child']))
    expect(Object.values(result.document.images!).map(data => data[0]).sort()).toEqual([1, 2])
  })

  it('resolves images bound from the imported page inside a linked report', async () => {
    const project = await book(1)
    project.layout.reports.report1 = { workspace: 'files', path: 'tile.report' }
    project.datasets.data1 = { rows: [{ photo: 'asset7' }] }
    const template = detail('tile')
    template.bands.find(b => b.type === 'detail')!.elements = [
      { id: 'image', kind: 'image', sourceExpression: 'field.photo', x: 0, y: 0, width: 10, height: 10 },
    ] as typeof template.bands[number]['elements']
    const input = await preparePageLayout(project, { report1: { template, data: { rows: [] } } })
    const imported = Uint8Array.of(5)
    input.book.images.asset7 = imported
    const { document } = composeLayoutBook(input, 'body', {}, () => ({
      resources: {
        imageSizes: { asset7: { width: 1, height: 1 } },
        resolveImage(ref) { throw new Error('Unexpected external lookup: ' + ref) },
      },
    }))
    expect(Object.values(document.images!)).toContain(imported)
    expect(JSON.stringify(document.pages)).toContain('imageId')
  })

  it.each([false, true])('keeps file-root resolution for linked cells with imported images = %s', async withImages => {
    const project = await book(1)
    project.layout.reports.report1 = { workspace: 'files', path: 'tile.report' }
    project.datasets.data1 = { rows: [{ photo: 'sample1.png' }] }
    const template = detail('tile')
    template.bands.find(b => b.type === 'detail')!.elements = [
      { id: 'image', kind: 'image', sourceExpression: 'field.photo', x: 0, y: 0, width: 10, height: 10 },
    ] as typeof template.bands[number]['elements']
    const input = await preparePageLayout(project, { report1: { template, data: { rows: [] } } })
    if (withImages) input.book.images.other = Uint8Array.of(5)
    const root = resolve('tests/sample/images')
    const { document } = composeLayoutBook(input, 'body', {}, () => ({ workingDirectory: root, resources: { fileRoot: root } }))
    expect(Object.values(document.images!).some(data => data.length > 1)).toBe(true)
    expect(JSON.stringify(document.pages)).toContain('imageId')
  })

  it('rejects malformed references, conflicting IDs and unknown versions', async () => {
    const project = await book()
    expect(() => bindLayoutReport(project, 'pattern1', undefined, 'detail', 'missing')).toThrow('Unknown report')
    expect(() => insertLayoutReport(project, 0, 'report1', 'unknown')).toThrow('Unknown dataset')
    expect(() => insertLayoutReport(project, 0, 'report1')).toThrow('Missing report data')
    expect(() => moveLayoutSection(project, 0, 1)).toThrow('position')
    expect(() => removeLayoutReport(project, 0)).toThrow('report section')
    project.layout.sections.push(project.layout.sections[0]!)
    expect(() => validatePageLayout(project)).toThrow('Duplicate')
    await expect(openPageLayout(new Blob(['TSP30000']))).rejects.toThrow('Invalid page composition')
  })
})

describe('Definition underlays', () => {
  const image = new Blob([Uint8Array.of(137, 80, 78, 71, 13, 10, 26, 10)], { type: 'image/png' })
  const guide = { image, name: 'draft.pdf', page: 2, ratio: 2, lockedRatio: true, visible: true,
    x: -5, y: 6, width: 180, height: 90, opacity: 0.3 }

  it('keeps guides outside artwork, data, pagination and printed pages through edits and reordering', async () => {
    const base = insertLayoutReport(await book(), 0, detail('intro'), { rows: rows(1) })
    const underlays = base.layout.sections.map(({ id }, i) => ({ ...guide, sectionId: id, visible: i === 0 }))
    const project = { ...base, underlays }
    const file = savePageLayout(project)
    const parts = pageLayoutParts(project)
    expect(parts).toHaveLength(base.assets.length + 3)
    expect(await new Blob(parts).arrayBuffer()).toEqual(await file.arrayBuffer())
    const restored = await openPageLayout(file)
    expect(restored.underlays?.map(u => ({ ...u, image: u.image.type }))).toEqual(underlays.map(u => ({ ...u, image: image.type })))
    expect(await restored.underlays![1]!.image.arrayBuffer()).toEqual(await image.arrayBuffer())
    expect(layoutComposition(restored)).toEqual(layoutComposition(base))
    expect((await composePageLayout(restored, 'body')).document.pages).toEqual((await composePageLayout(base, 'body')).document.pages)
    const edited = pageLayoutFromComposition(layoutComposition(restored), restored)
    const moved = moveLayoutSection(edited, 0, 1)
    expect(moved.underlays).toEqual(restored.underlays)
    expect(removeLayoutReport(moved, 1).underlays).toEqual([restored.underlays![1]])
    await expect(openPageLayout(file.slice(0, -1))).rejects.toThrow('Incomplete')
  })

  it('rejects invalid geometry, duplicate guides and unknown sections', async () => {
    const project = await book()
    const u = { ...guide, sectionId: project.layout.sections[0]!.id }
    for (const bad of [{ width: 0 }, { height: -1 }, { x: NaN }, { opacity: 1.1 }, { page: 0 }, { sectionId: 'missing' }]) {
      expect(() => savePageLayout({ ...project, underlays: [{ ...u, ...bad }] })).toThrow('Invalid layout underlay')
    }
    expect(() => savePageLayout({ ...project, underlays: [u, u] })).toThrow('Invalid layout underlay')
  })
})

describe('Placing existing layout patterns', () => {
  const use = { mode: 'reuse', patternId: 'pattern1', start: 'page', gap: 0 } as const

  it('reuses three definitions in seven positions across page breaks, saving and editing', async () => {
    let p = await book(1)
    const id = p.layout.patterns.pattern1!.reports!.detail!
    const input = rows(10)
    for (const n of [2, 3]) {
      p = insertLayoutPattern(p, n - 1, { ...use, mode: 'duplicate', copyReports: [id] }, input)
    }
    for (const n of [1, 2, 1, 3]) {
      p = insertLayoutPattern(p, p.layout.sections.length, { ...use, patternId: 'pattern' + n }, { rows: input })
    }
    input[0]!.label = 'changed'
    expect(Object.keys(p.layout.patterns)).toHaveLength(3)
    expect(new Set(p.layout.sections.map(s => s.dataKey)).size).toBe(7)
    expect(new Set(p.layout.sections.map(s => s.id)).size).toBe(7)
    const view = layoutComposition(p)
    expect(view.data.sections.map(s => s.pattern)).toEqual([1, 2, 3, 1, 2, 1, 3].map(n => 'pattern' + n))
    view.templates!.pattern1!.detail = detail('shared')
    view.data.sections[3]!.records[0]!.values.label = 'only'
    const saved = await openPageLayout(savePageLayout(pageLayoutFromComposition(view, p)))
    const out = await composePageLayout(saved, 'body')
    expect(out.pages.map(page => page.kind !== 'legacy' && page.definition)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
    for (const [i, page] of out.document.pages.entries()) {
      const text = JSON.stringify(page)
      expect(text.includes('shared')).toBe([0, 5, 6, 9, 10].includes(i))
      expect(text.includes('sharedonly')).toBe(i === 5)
      expect(text).not.toContain('changed')
    }
  })

  it('separates the grid and data while retaining chosen report links and duplicating a report once across areas', async () => {
    const p = await book(2)
    const original = p.layout.patterns.pattern1!
    const id = original.reports!.detail!
    const area = { ...compositionAreas(layoutComposition(p), 'pattern1')[0]!, height: 60, rows: 1 }
    original.areas = [area, { ...area, id: 'B', y: 60, source: { type: 'independent' } }]
    p.layout.reports.other = detail('heading')
    original.reports = { areas: { A: { detail: id, heading: 'other', replaced: { detail: ['price'] } }, B: { detail: id } } }
    const copy = insertLayoutPattern(p, 1, { ...use, mode: 'duplicate', copyReports: [id], areaData: { B: rows(3) } }, rows(1))
    const pattern = copy.layout.patterns.pattern2!
    const a = pattern.reports!.areas!.A!
    expect(a.heading).toBe('other')
    expect(a.replaced).toBeUndefined()
    expect(a.detail).not.toBe(id)
    expect(pattern.reports!.areas!.B!.detail).toBe(a.detail)
    expect(copy.layout.reports[a.detail!]).not.toBe(p.layout.reports[id])
    expect(Object.keys(copy.layout.reports)).toHaveLength(3)
    pattern.areas![0]!.columns = 2
    expect(original.areas[0]!.columns).toBe(4)
    expect(original.reports.areas!.A!.replaced).toEqual({ detail: ['price'] })
    const section = layoutComposition(copy).data.sections[1]!
    expect(section.areaRecords!.B).toHaveLength(3)
    expect(section.records).toHaveLength(1)
    expect(() => insertLayoutPattern(p, 1, { ...use, areaData: { A: rows(2) } }, rows(1))).toThrow('independent')
  })

  it('keeps or embeds a file reference, preserving the resource base after reopening and subsequent copies', async () => {
    const file = { workspace: 'team', path: 'nested/item.report' }
    const p = await book(1)
    const id = p.layout.patterns.pattern1!.reports!.detail!
    p.layout.reports[id] = file
    const resolved = await resolveLayoutReports(p, () => ({ template: detail('local'), data: { rows: [] } }))
    const settings = { ...use, mode: 'duplicate', copyReports: [id] } as const
    expect(() => insertLayoutPattern(p, 1, settings, rows(2))).toThrow('resolved report')
    const linked = insertLayoutPattern(p, 1, { ...settings, copyReports: [] }, rows(2))
    expect(linked.layout.patterns.pattern2!.reports!.detail).toBe(id)
    const copy = insertLayoutPattern(p, 1, settings, rows(2), resolved)
    const local = copy.layout.patterns.pattern2!.reports!.detail!
    expect(copy.layout.reports[local]).toEqual(resolved[id]!.template)
    expect(copy.layout.reports[local]).not.toBe(resolved[id]!.template)
    expect(copy.layout.reports[id]).toBe(file)
    const only = { ...copy, layout: { ...copy.layout, sections: copy.layout.sections.slice(1),
      patterns: { pattern2: copy.layout.patterns.pattern2! } } }
    const restored = await openPageLayout(savePageLayout(only))
    expect(Object.keys(await resolveLayoutReports(restored))).toEqual([])
    const view = layoutComposition(restored)
    expect(view.templates!.pattern2!.linked!.detail!.options!.workingDirectory).toBe('nested')
    view.templates!.pattern2!.detail = detail('independent')
    const edited = pageLayoutFromComposition(view, restored)
    const again = insertLayoutPattern(edited, 1, { ...settings, patternId: 'pattern2', copyReports: [local] }, rows(1))
    const next = again.layout.sections[1]!
    if (next.kind !== 'pattern') throw new Error('Expected pattern')
    expect(again.layout.reportOrigins![again.layout.patterns[next.patternId]!.reports!.detail!]).toEqual(file)
    expect(JSON.stringify((await composePageLayout(again, 'body')).document.pages)).toContain('independent')
  })

  it('uses logical positions, checks the preceding section and rejects invalid data without mutating the source', async () => {
    const p = insertLayoutReport(await book(1), 1, detail('separate'), { rows: rows(1) })
    const original = JSON.stringify(p)
    const placed = insertLayoutPattern(p, 1, { ...use, start: 'after' }, rows(2))
    expect(placed.layout.sections.map(s => s.kind)).toEqual(['pattern', 'pattern', 'report'])
    expect((await composePageLayout(placed, 'body')).pages).toHaveLength(2)
    expect(insertLayoutPattern(p, 2, use, rows(1)).layout.sections[2]).toMatchObject({ patternId: 'pattern1' })
    expect(() => insertLayoutPattern(p, 2, { ...use, start: 'after' }, rows(1))).toThrow('preceding')
    expect(() => insertLayoutPattern(p, 4, use, rows(1))).toThrow('position')
    expect(() => insertLayoutPattern(p, 1, { ...use, patternId: 'unknown' }, rows(1))).toThrow('Unknown pattern')
    expect(() => insertLayoutPattern(p, 1, { ...use, mode: 'duplicate', copyReports: ['bad'] }, rows(1))).toThrow('pattern report')
    expect(() => insertLayoutPattern(p, 1, use, [])).toThrow('array of records')
    expect(JSON.stringify(p)).toBe(original)
  })
})

describe('pattern editing before binding', () => {
  const reuse = { mode: 'reuse', patternId: 'pattern1', start: 'after', gap: 0 } as const
  it('keeps empty placements out of print and preserves the shared grid after saving', async () => {
    const original = pageLayoutFromComposition(emptyLayout(300, 400, 2, 4))
    const again = insertLayoutPattern(original, 1, reuse)
    const copy = insertLayoutPattern(again, 2, { ...reuse, mode: 'duplicate', copyReports: [] })
    const added = insertLayoutPattern(copy, 3, { mode: 'new', master: { width: 300, height: 400, rows: 3, columns: 1 }, start: 'page', gap: 0 })
    const box = { x: 20, y: 30, width: 240, height: 320 }
    const saved = await openPageLayout(savePageLayout(setLayoutPatternFrame(added, 1, box)))
    expect(layoutPatternFrame(saved.layout, 0)).toEqual(box)
    expect(layoutPatternFrame(saved.layout, 2)).toEqual({ x: 0, y: 0, width: 300, height: 400 })
    const project = layoutComposition(saved, {})
    expect(validateComposition(project)).toHaveLength(0)
    expect(compositionDefinition(project, 3).items).toHaveLength(3)
    expect(compositionDefinition(project, 1).items[0]).toMatchObject({ x: 20, y: 30, width: 120, height: 80 })
    const bound = await bindLayoutRows(project, 1, rows(10), blank)
    const pages = paginateComposition(bound.data)
    expect(pages.map(p => p.items.length)).toEqual([8, 2])
    expect(pages[1]!.items[0]).toMatchObject({ x: 20, y: 30, width: 120, height: 80 })
    expect(() => setLayoutPatternFrame(added, 0, { ...box, width: 300 })).toThrow('grid geometry')
    expect(() => setLayoutPatternFrame(added, 0, { ...box, width: 0 })).toThrow('positive dimensions')
  })

  it('intersects shared offsets and facing margins before a drag can leave the paper', () => {
    const project = insertLayoutPattern(pageLayoutFromComposition(emptyLayout(300, 400, 2, 2)), 1, reuse)
    const pattern = project.layout.patterns.pattern1!
    pattern.master.margins = { left: 20, right: 30, top: 50, bottom: 50 }
    pattern.left = { ...pattern.master, margins: { left: 10, right: 40, top: 50, bottom: 50 } }
    const second = project.layout.sections[1]!
    if (second.kind !== 'pattern') throw new Error('Expected pattern')
    second.offset = { x: 15, y: -25 }
    const limits = layoutPatternLimits(project.layout, 0)
    expect(limits).toEqual({ x: 10, y: 25, right: 285, bottom: 400, minWidth: 2, minHeight: 2 })
    const frame = { x: limits.x, y: limits.y, width: 275, height: 375 }
    expect(layoutPatternFrame(setLayoutPatternFrame(project, 0, frame).layout, 1)).toMatchObject({ x: 25, y: 0 })
  })

  it('edits one linked area in placed coordinates without converting or moving its neighbour', () => {
    const layout = emptyLayout(300, 400, 2, 2)
    const a = { ...compositionAreas(layout, 'pattern1')[0]!, height: 150 }
    const project = pageLayoutFromComposition(setCompositionAreas(layout, 'pattern1', [a,
      { ...a, id: 'B', source: { type: 'continue', from: 'A' }, y: 200 }]))
    const section = project.layout.sections[0]!
    if (section.kind !== 'pattern') throw new Error('Expected pattern')
    section.offset = { x: 20, y: 0, endX: -40 }
    const box = { x: 28, y: 205, width: 200, height: 145 }
    const next = setLayoutPatternFrame(project, 0, box, 'B')
    expect(layoutPatternFrame(next.layout, 0, 'B')).toEqual(box)
    expect(layoutPatternFrame(next.layout, 0, 'A')).toEqual(layoutPatternFrame(project.layout, 0, 'A'))
    expect(() => setLayoutPatternFrame(next, 0, { ...box, y: 100 }, 'B')).toThrow('Overlapping')
  })
})

describe('Workspace JSON references', () => {
  const source = { workspace: 'shared', path: 'menus/items.json' }
  const specials = { workspace: 'drafts', path: 'specials.json' }
  it('round trips main and independent links while changing rows and leaves snapshots self-contained', async () => {
    const original = emptyLayout(300, 400, 2, 2)
    const a = { ...compositionAreas(original, 'pattern1')[0]!, height: 150 }
    const split = setCompositionAreas(original, 'pattern1', [a,
      { ...a, id: 'B', source: { type: 'independent' }, y: 200 }])
    const main = await bindLayoutRows(split, 0, rows(5), blank, 'A')
    const parent = pageLayoutFromComposition(await bindLayoutRows(main, 0, [{ special: 'Soup' }], blank, 'B'))
    const section = parent.layout.sections[0]!
    if (section.kind !== 'pattern') throw new Error('Expected a pattern')
    const independent = section.areaDataKeys!.B!
    parent.layout.dataFiles = { [section.dataKey]: source, [independent]: specials }
    const saved = await openPageLayout(savePageLayout(parent))
    expect(saved.layout.dataFiles).toEqual(parent.layout.dataFiles)
    const changed = await bindLayoutRows(layoutComposition(saved), 0, { rows: [{ special: 'Fruit' }] }, blank, 'B')
    const updated = pageLayoutFromComposition(changed, saved)
    expect(updated.layout.dataFiles).toEqual(parent.layout.dataFiles)
    expect(updated.datasets[section.dataKey]).toEqual(saved.datasets[section.dataKey])
    expect(updated.datasets[independent]).toEqual([{ design: 'blank', values: { special: 'Fruit' } }])
    const frozen = freezeLayout(updated, {}, { images: {}, subreports: {} })
    expect(frozen.layout).not.toHaveProperty('dataFiles')
    expect(updated.layout.dataFiles![independent]).toEqual(specials)
    const snapshot = await openPageLayout(savePageLayout(frozen))
    expect(snapshot.layout).not.toHaveProperty('dataFiles')
    expect(snapshot.datasets).toEqual(updated.datasets)
    expect(snapshot.layout.snapshot!.dataFiles).toEqual(updated.layout.dataFiles)
    const { snapshot: capture, ...layout } = snapshot.layout
    const live = await openPageLayout(savePageLayout({ ...snapshot, layout: { ...layout, dataFiles: capture!.dataFiles } }))
    expect(live.layout.dataFiles).toEqual(updated.layout.dataFiles)
    expect(live.layout).not.toHaveProperty('snapshot')
    snapshot.layout.snapshot!.dataFiles = { missing: source }
    expect(() => savePageLayout(snapshot)).toThrow('Unknown dataset')
    snapshot.layout.snapshot!.dataFiles = updated.layout.dataFiles
    snapshot.layout.dataFiles = updated.layout.dataFiles
    expect(() => savePageLayout(snapshot)).toThrow(/snapshot/)
  })

  it('validates dataset keys and JSON references before writing an archive', async () => {
    const project = await book()
    project.layout.dataFiles = { unknown: source }
    expect(() => savePageLayout(project)).toThrow('Unknown dataset')
    for (const value of [null, 1, [], { data1: null }, { data1: { workspace: '', path: 'menu.json' } },
      { data1: { workspace: 'shared', path: ' ' } }, { data1: { workspace: 'shared', path: 1 } }]) {
      project.layout.dataFiles = value as typeof project.layout.dataFiles
      expect(() => savePageLayout(project)).toThrow(/Invalid .*data file/)
    }
  })

  it('updates the shared dataset once for all linked placements and keeps the JSON source', async () => {
    const parent = await book(2)
    parent.layout.dataFiles = { data1: source }
    parent.layout.sections.push({ id: 'other', kind: 'pattern', patternId: 'pattern1', dataKey: 'data1', furniture: [] })
    const changed = await bindLayoutRows(layoutComposition(parent), 1, [{ label: 'new' }], blank)
    const saved = await openPageLayout(savePageLayout(pageLayoutFromComposition(changed, parent)))
    expect(saved.layout.dataFiles).toEqual({ data1: source })
    expect(paginateComposition(layoutComposition(saved).data).map(s => s.items[0]!.record.values.label)).toEqual(['new', 'new'])
  })
})
