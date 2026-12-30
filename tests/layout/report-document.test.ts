import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  bindLayoutRows, savePageLayout, insertLayoutReport, pageLayoutFromComposition, resolveLayoutReports, freezeLayout, compileReportDocument, composeProject, createReport, createReportBook, createReportFromFile, materializeComposition,
  emptyLayout, openComposition, openReportDocument, parseTemplateJson, readReportTemplate,
  saveComposition, saveReportDocument, stringifyTemplateJson, type ReportTemplate,
} from '../../src/node.js'

const pageSettings = {
  size: 'custom', width: 160, height: 80, orientation: 'landscape' as const,
  marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0,
}
const field = { id: 'name', kind: 'textField', expression: 'field.label', x: 0, y: 0, width: 100, height: 18 }
const legacy = {
  name: 'item', pageSettings, testDataPath: 'test.json',
  bands: [
    { id: 'notes', type: 'draft', height: 20, elements: [{ ...field, expression: "'draft'" }] },
    { id: 'header', type: 'title', enabled: false, height: 10, elements: [] },
    { id: 'row', type: 'detail', height: 20, elements: [field] },
  ],
}
const data = { rows: [{ label: 'original' }] }

describe('shared report documents', () => {
  it('opens sparse unversioned files, retains editing metadata and prints only enabled bands', () => {
    const original = JSON.stringify(legacy)
    const source = openReportDocument(original)
    const saved = saveReportDocument(source)
    expect(JSON.parse(saved).reportVersion).toBe(1)
    const reopened = openReportDocument(saved)
    expect(reopened.testDataPath).toBe('test.json')
    expect(reopened.bands.find(b => b.type === 'draft')!.elements[0]!.expression).toBe("'draft'")
    const compiled = readReportTemplate(original)
    expect(compiled).toEqual(compileReportDocument(reopened))
    expect(compiled.bands.title).toBeUndefined()
    expect(compiled).not.toHaveProperty('testDataPath')
    const doc = createReport(reopened, data)
    expect(doc.pages).toEqual(createReport(compiled, data).pages)
    expect(doc.pages[0]).toMatchObject({ width: 160, height: 80 })
    expect(JSON.stringify(doc.pages)).toContain('original')
    expect(JSON.stringify(doc.pages)).not.toContain('draft')
    expect(JSON.stringify(createReport(reopened, { rows: [{ label: 'edited' }] }).pages)).toContain('edited')
  })

  it('isolates mutable defaults across elements and simultaneous copies of sparse documents', () => {
    const json = JSON.stringify({ bands: [{ type: 'detail', elements: [
      { kind: 'path' }, { kind: 'path', pathGradient: { x1: 0 } },
    ] }] })
    function paths() {
      return openReportDocument(json).bands.find(b => b.type === 'detail')!.elements
    }
    const [first, sibling] = paths()
    const other = paths()[0]!
    first!.pathSubpaths[0]!.anchors[0]!.x = 20
    first!.shapeGradient.stops[0]!.color = '#ABCDEF'
    first!.pathGradient.stops[0]!.color = '#ABCDEF'
    first!.pathStrokeDash.push(10)
    first!.formFieldOptions.push({ value: 'a', label: 'A' })
    for (const element of [sibling!, other, paths()[0]!]) {
      expect(element.pathSubpaths[0]!.anchors[0]!.x).toBe(0)
      expect(element.shapeGradient.stops[0]!.color).toBe('#FFFFFF')
      expect(element.pathGradient.stops[0]!.color).toBe('#FFFFFF')
      expect(element.pathStrokeDash).toEqual([])
      expect(element.formFieldOptions).toEqual([])
      expect(element.tableColumns).not.toBe(first!.tableColumns)
      expect(element.crosstabRowGroups).not.toBe(first!.crosstabRowGroups)
      expect(element.crosstabColumnGroups).not.toBe(first!.crosstabColumnGroups)
      expect(element.crosstabMeasures).not.toBe(first!.crosstabMeasures)
    }
  })

  it('accepts native templates and restores exact subarray bytes', () => {
    const template: ReportTemplate = { page: pageSettings, bands: {} }
    expect(readReportTemplate(JSON.stringify(template))).toEqual(template)
    const binary = {
      data: new Uint8Array([1, 2, 3]).subarray(1), colors: new Uint32Array([0xffffffff]),
      points: new Float32Array([0, 1.25, -1.5]).subarray(1),
    }
    expect(parseTemplateJson(stringifyTemplateJson(binary))).toEqual(binary)
    expect(() => stringifyTemplateJson({ expression: () => 1 })).toThrow('serializable')
    expect(() => readReportTemplate('{}')).toThrow('Invalid report template')
    expect(() => openReportDocument(JSON.stringify({ ...legacy, reportVersion: 2 }))).toThrow('version')
  })

  it('never opens a native template or malformed input as an empty editable file', () => {
    for (const invalid of ['{}', 'null', '{"page":{},"bands":{"details":[]}}']) {
      expect(() => openReportDocument(invalid)).toThrow('editable report')
    }
  })

  it('normalizes sparse inputs and checks versions for every layout entry point', async () => {
    const sparse = JSON.parse(JSON.stringify(legacy))
    const doc = createReport(sparse, data)
    expect(JSON.stringify(doc.pages)).toContain('original')
    const native = readReportTemplate(JSON.stringify(legacy))
    const mixed = createReportBook([{ template: native, data }, { template: sparse, data }])
    expect(mixed.pages).toHaveLength(2)
    const project = emptyLayout(160, 80, 1, 1)
    project.templates = { pattern1: { heading: sparse, detail: sparse } }
    const book = await materializeComposition(project)
    expect(book.patterns.pattern1!.content).toEqual({ detail: native, heading: native })
    sparse.reportVersion = 2
    expect(() => createReport(sparse, data)).toThrow('version')
    expect(() => createReportBook([{ template: sparse, data }])).toThrow('version')
    expect(() => saveReportDocument(sparse)).toThrow('version')
    await expect(materializeComposition(project)).rejects.toThrow('version')
  })

  it('rejects a table child outside a table without painting a substitute shape', () => {
    const source = openReportDocument(JSON.stringify(legacy))
    source.bands.find(b => b.type === 'detail')!.elements[0]!.kind = 'tableRow'
    expect(() => compileReportDocument(source)).toThrow('tableRow')
  })

  it('reads versioned, unversioned and native parent and child reports relative to the file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'report-model-'))
    try {
      const parent = openReportDocument(JSON.stringify({
        pageSettings, bands: [{ type: 'detail', height: 40, elements: [
          { ...field, kind: 'subreport', height: 40, templateExpression: "'child.report'" },
        ] }],
      }))
      const child = JSON.stringify({ pageSettings, bands: [{ type: 'detail', height: 20,
        elements: [{ ...field, expression: "'child-output'" }] }] })
      const path = join(dir, 'main.report')
      for (const [main, sub] of [
        [saveReportDocument(parent), child],
        [JSON.stringify(compileReportDocument(parent)), saveReportDocument(openReportDocument(child))],
        [JSON.stringify(parent), JSON.stringify(readReportTemplate(child))],
      ] as const) {
        writeFileSync(path, main)
        writeFileSync(join(dir, 'child.report'), sub)
        const result = createReportFromFile(path, data)
        expect(JSON.stringify(result.pages)).toContain('child-output')
      }
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  it('reflows stored patterns with new data and resolves an external band at its one-based position', async () => {
    const initial = emptyLayout(160, 80, 1, 1)
    const detail = openReportDocument(JSON.stringify(legacy))
    initial.templates = { pattern1: { detail } }
    const blank = { design: 'blank', values: {} }
    const project = await openComposition(saveComposition(await bindLayoutRows(initial, 0, data, blank)))
    expect((await composeProject(project, 'body')).pages).toHaveLength(1)
    const changed = await bindLayoutRows(project, 0, [{ label: 'first' }, { label: 'second' }], blank)
    changed.insertion = { before: 2, file: { workspace: 'w', path: 'chapter.report' } }
    const restored = await openComposition(saveComposition(changed))
    await expect(composeProject(restored, 'body')).rejects.toThrow('resolver')
    const doc = await composeProject(restored, 'body', undefined, file => {
      expect(file).toEqual(changed.insertion!.file)
      return { template: detail, data }
    })
    expect(doc.pages).toHaveLength(3)
    for (const [i, label] of ['first', 'original', 'second'].entries()) {
      expect(JSON.stringify(doc.pages[i])).toContain(label)
    }
    expect(project.data.sections[0]!.records).toHaveLength(1)
  })
})

describe('Report underlays', () => {
  const guide = {
    image: Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='), ch => ch.charCodeAt(0)),
    visible: false, lockedRatio: true, name: 'proof.pdf', page: 5, x: -2, y: 5, width: 8, height: 8, ratio: 1, opacity: 0.33,
  }

  it('preserves a PNG in editable documents without changing any output band', () => {
    const document = openReportDocument(JSON.stringify(legacy))
    const saved = saveReportDocument({ ...document, underlay: guide })
    expect(openReportDocument(saved).underlay).toEqual(guide)
    expect(readReportTemplate(saved)).toEqual(compileReportDocument(document))
    for (const invalid of [{ width: 0 }, { opacity: 2 }, { image: 'url' }, { image: Uint8Array.of(42) }, { page: 0 }]) {
      expect(() => openReportDocument(stringifyTemplateJson({ ...document, underlay: { ...guide, ...invalid } }))).toThrow('Invalid report underlay')
    }
  })

  it('leaves the paper with its original report on insertion, linking and freezing', async () => {
    const template = { ...openReportDocument(JSON.stringify(legacy)), underlay: guide }
    const base = pageLayoutFromComposition(emptyLayout(160, 80, 1, 1))
    const embedded = insertLayoutReport(base, 0, template, data)
    expect(Object.values(embedded.layout.reports)[0]).not.toHaveProperty('underlay')
    const nested = Object.keys(embedded.layout.reports)[0]!
    embedded.layout.reports[nested] = template
    expect(() => savePageLayout(embedded)).toThrow('A nested report cannot own a paper underlay')
    const linked = insertLayoutReport(base, 0, { workspace: 'local', path: 'test.report' })
    const resolved = await resolveLayoutReports(linked, async () => ({ template, data }))
    expect(Object.values(resolved)[0]!.template).not.toHaveProperty('underlay')
    const frozen = freezeLayout(linked, resolved, { images: {}, subreports: {} })
    expect(Object.values(frozen.layout.snapshot!.reports)[0]!.template).not.toHaveProperty('underlay')
    expect(template.underlay).toBe(guide)
  })
})
