import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  createReport, evaluateExpression, formatValue, Font, TextMeasurer, type BandDef, type ElementDef, type RenderDocument,
  type RenderNode, type RenderText, type ReportTemplate, type TextFieldDef,
} from '../../src/index.js'

const font = Font.load(Uint8Array.from(readFileSync('tests/fixtures/fonts/NotoSans-Regular.ttf')).buffer)
const fontMap = new Map([['default', new TextMeasurer(font)]])
const page = { width: 260, height: 180 }
function field(expression: TextFieldDef['expression'], y = 0): TextFieldDef {
  return { type: 'textField', x: 0, y, width: 120, height: 20, expression }
}
function report(elements: ElementDef[], height = 60): ReportTemplate {
  return { page, bands: { details: [{ height, elements }] } }
}
function texts(doc: RenderDocument) {
  const lines: (RenderText & { top: number })[] = []
  function walk(nodes: RenderNode[], top: number) {
    for (const node of nodes) {
      if (node.type === 'text') lines.push({ ...node, top: top + node.y })
      if (node.type === 'group') walk(node.children, top + node.y)
    }
  }
  for (const page of doc.pages) walk(page.children, 0)
  return lines
}
function values(doc: RenderDocument) {
  return texts(doc).map(t => t.text)
}

describe('Report template contracts', () => {
  it('uses defaults in strings, callbacks, deferred fields and variable initialization without changing input', () => {
    const t = report([field('param.title'), field((_f, _v, p) => p.rate, 20),
      { ...field('param.title', 40), evaluationTime: 'report' }, field('vars.amount', 60)], 80)
    t.parameters = [
      { name: 'title', type: 'string', defaultValue: 'Invoice' },
      { name: 'rate', type: 'number', defaultValue: 5 },
    ]
    t.variables = [{ name: 'amount', calculation: 'sum', expression: 'field.n', initialValue: 'param.rate' }]
    const input = { rows: [{ n: 2 }], parameters: Object.freeze({}) }
    expect(values(createReport(t, input))).toEqual(['Invoice', '5', 'Invoice', '7'])
    expect(values(createReport(t, { rows: input.rows, parameters: { title: null, rate: 0 } })))
      .toEqual(['null', '0', 'null', '2'])
    expect(input.parameters).toEqual({})
  })

  it('uses the child defaults only for parameters the parent omitted', () => {
    const child = report([field('param.label'), field('param.total', 20)])
    child.parameters = [
      { name: 'label', type: 'string', defaultValue: 'Child' },
      { name: 'total', type: 'number', defaultValue: 100 },
    ]
    const parent = report([{ type: 'subreport', x: 0, y: 0, width: 200, height: 60,
      templateExpression: "'child'", parameters: [{ name: 'total', expression: 'field.total' }] }])
    const doc = createReport(parent, { rows: [{ total: 0 }] }, { resolveSubreportTemplate: () => ({ template: child }) })
    expect(values(doc)).toEqual(['Child', '0'])
  })

  it('applies all conditional overrides with false and zero, without leaking into the next row', () => {
    const t = report([{ ...field('field.id'), style: 'amount', height: 48 }], 48)
    t.styles = [{ name: 'amount', fontFamily: 'default', fontSize: 10, underline: true, strikethrough: false,
      conditionalStyles: [{ condition: 'field.alert', underline: false, strikethrough: true, vAlign: 'bottom', opacity: 0 }] }]
    const doc = createReport(t, { rows: [{ id: 'A', alert: true }, { id: 'B', alert: false }] }, { fontMap })
    const [a, b] = texts(doc)
    expect(a!.underline).toBe(false)
    expect(a!.strikethrough).toBe(true)
    expect(a!.top).toBeGreaterThan(25)
    expect(b!.top).toBeLessThan(60)
    expect(b!.underline).toBe(true)
    expect(b!.strikethrough).toBeFalsy()
    const band = doc.pages[0]!.children[0]!
    expect(band.type === 'group' && band.children[0]).toMatchObject({ opacity: 0 })
  })

  it('evaluates conditions and overrides on nested frame children', () => {
    const template = report([{ type: 'frame', x: 0, y: 0, width: 160, height: 50, elements: [
      { ...field('field.secret'), printWhenExpression: 'field.show' },
      { ...field('field.name', 20), onBeforeRender: () => field('field.alias', 20) },
    ] }])
    const rows = [{ secret: 'hidden', show: false, name: 'before', alias: 'after' }]
    expect(values(createReport(template, { rows }))).toEqual(['after'])
  })

  it('keeps repetition state per field even when bands share coordinates and expressions', () => {
    const makeBand = (): BandDef => ({ height: 20, elements: [
      { ...field('field.value'), isPrintRepeatedValues: false, onBeforeRender: elem => ({ ...elem }) },
    ] })
    const t = { page, bands: { details: [makeBand(), makeBand()] } }
    expect(values(createReport(t, { rows: [{ value: 'X' }, { value: 'X' }, { value: 'Y' }] })))
      .toEqual(['X', 'X', 'Y', 'Y'])
  })

  it('removes the union of hidden strips once, preserving a visible neighbour', () => {
    const hidden = { ...field('field.a'), isRemoveLineWhenBlank: true, printWhenExpression: 'false' }
    const t = report([hidden, { ...hidden, x: 120 }, field('field.b', 20)], 40)
    const input = { rows: [{ b: 'B' }] }
    expect(texts(createReport(t, input))[0]!.top).toBe(0)
    t.bands.details![0]!.elements!.push({ ...field('field.b'), x: 120 })
    expect(texts(createReport(t, input))[0]!.top).toBe(20)
  })

  it('collapses blank and suppressed lines before deciding page breaks', () => {
    const t = report([{ ...field('field.label'), blankWhenNull: true, isRemoveLineWhenBlank: true,
      isPrintRepeatedValues: false }, field('field.value', 20)], 40)
    t.page = { width: 240, height: 80 }
    const rows = [{ label: 'A', value: 1 }, { label: 'A', value: 2 }, { label: null, value: 3 }]
    const doc = createReport(t, { rows })
    expect(doc.pages).toHaveLength(1)
    expect(texts(doc).map(n => [n.text, n.top])).toEqual([['A', 0], ['1', 20], ['2', 40], ['3', 60]])
  })

  it.each([false, true])('binds nested cell elements to the current item and restores the parent (flow=%s)', flow => {
    const t = report([{ type: 'table', x: 0, y: 0, width: 140, height: 40, columns: [{ width: 140 }],
      dataSourceExpression: 'field.items',
      detailRows: [{ height: 24, cells: [{ elements: [
        { ...field('field.name'), printWhenExpression: 'field.visible' },
      ] }] }],
      footerRows: [{ height: 20, cells: [{ expression: 'field.name' }] }],
    }])
    if (flow) t.layoutMode = 'flow'
    const rows = [{ name: 'Parent', items: [{ name: 'One', visible: true }, { name: 'Two', visible: false }] }]
    expect(values(createReport(t, { rows }))).toEqual(['One', 'Parent'])
  })
})

describe('Image and table resources', () => {
  it('defers image lookup, preserves the source row and resolves once per ID', () => {
    const t = report([{ type: 'image', x: 8, y: 4, width: 80, height: 40,
      sourceExpression: 'field.id', lazy: true, hAlign: 'center', onError: 'error' }])
    const calls: string[] = []
    const data = new Uint8Array([1, 2, 3])
    const doc = createReport(t, { rows: [{ id: 'left' }, { id: 'right' }, { id: 'left' }] }, {
      resources: {
        resolveImage(id) { calls.push(id); return data },
        resolveImageSize() { return { width: 40, height: 40 } },
      },
    })
    expect(doc.pages).toHaveLength(1)
    expect(calls).toEqual([])
    expect(doc.images).toEqual({ left: data, right: data })
    expect(doc.images!.left).toBe(data)
    const positions: number[] = []
    function visit(nodes: RenderNode[], x = 0) {
      for (const n of nodes) {
        if (n.type === 'image') positions.push(x + n.x)
        if (n.type === 'group') visit(n.children, x + n.x)
      }
    }
    visit(doc.pages[0]!.children)
    expect(positions).toEqual([28, 28, 28])
    expect(calls).toEqual(['left', 'right'])
  })

  it('propagates a lazy image failure when drawing data is requested', () => {
    const t = report([{ type: 'image', x: 0, y: 0, width: 20, height: 20,
      source: 'required', lazy: true, onError: 'error' }])
    const doc = createReport(t, { rows: [{}] }, { resources: { resolveImage: () => null } })
    expect(() => doc.pages[0]!.children).toThrow('Image not found: required')
    expect(() => doc.images).toThrow('Image not found: required')
  })

  it('only reads own row properties for direct cell references', () => {
    const t = report([{ type: 'table', x: 0, y: 0, width: 100, height: 20,
      columns: [{ width: 100 }], detailRows: [{ height: 20, cells: [{ expression: 'field.title' }] }] }])
    const row = Object.create({ title: 'inherited' })
    expect(values(createReport(t, { rows: [row] }))).toEqual([])
  })

  it('does not evaluate a cell expression when child elements supply its content', () => {
    const t = report([{ type: 'table', x: 0, y: 0, width: 100, height: 20,
      columns: [{ width: 100 }], detailRows: [{ height: 20, cells: [{
        expression: () => { throw new Error('unused expression') },
        elements: [field('field.title')],
      }] }] }])
    expect(values(createReport(t, { rows: [{ title: 'Item' }] }))).toEqual(['Item'])
  })
})

describe('Table pagination with nested content', () => {
  it('does not suppress the first value when measuring page splits', () => {
    const t = report([{ type: 'table', x: 0, y: 0, width: 140, height: 24, columns: [{ width: 140 }],
      dataSourceExpression: 'field.items',
      detailRows: [{ height: 24, cells: [{ elements: [
        { ...field('field.name'), isPrintRepeatedValues: false },
      ] }] }],
    }], 24)
    t.page = { width: 240, height: 72 }
    const rows = [{ items: Array.from({ length: 7 }, () => ({ name: 'Once' })) }]
    const doc = createReport(t, { rows })
    expect(doc.pages.length).toBeGreaterThan(1)
    expect(values(doc)).toEqual(['Once'])
  })

  it('keeps a lazy image intact in the next fragment of a tall cell', () => {
    const t = report([{ type: 'table', x: 0, y: 0, width: 140, height: 24, columns: [{ width: 140 }],
      detailRows: [{ height: 140, cells: [{ elements: [
        { type: 'image', x: 0, y: 60, width: 20, height: 20, lazy: true, source: 'logo', scaleMode: 'fillFrame' },
      ] }] }],
    }], 24)
    t.layoutMode = 'flow'
    t.page = { width: 240, height: 80 }
    const calls: string[] = []
    const doc = createReport(t, { rows: [{}] }, {
      resources: { resolveImage(id) { calls.push(id); return new Uint8Array([1]) } },
    })
    expect(calls).toEqual([])
    function count(nodes: RenderNode[]): number {
      return nodes.reduce((n, el) => n + (el.type === 'image' ? 1 : el.type === 'group' ? count(el.children) : 0), 0)
    }
    expect(doc.pages.map(p => count(p.children))).toEqual([0, 1])
    expect(calls).toEqual(['logo'])
  })
})

it('limits the first chunk when only the table header fits on the current page', async () => {
  const { layoutTablePaged } = await import('../../src/layout/table-layout.js')
  const result = layoutTablePaged({
    columns: [{ width: 100 }],
    headerRows: [{ height: 20, cells: [{ text: 'Heading' }] }],
    detailRows: [{ height: 20, cells: [{ expression: 'field.title' }] }],
  }, 0, 0, 100, [{ title: 'A' }, { title: 'B' }, { title: 'C' }], {}, 0, 20)
  expect(result.renderedDataRows).toBe(1)
  expect(result.complete).toBe(false)
  expect(result.group.height).toBe(40)
})

describe('Subreport contracts', () => {
  const t = report([{ type: 'subreport', x: 0, y: 0, width: 140, height: 20,
    templateExpression: "'items'", usingCache: true }])
  const data = { rows: [{}] }

  it.each([false, true])('rejects malformed resolver results before caching (flow=%s)', flow => {
    const template: ReportTemplate = flow ? { ...t, layoutMode: 'flow' } : t
    const child = report([field('field.id')])
    for (const result of [child, undefined, {}, { template: null }, { template: {} },
      { template: { page: 'A4', bands: [] } }, { template: child, workingDirectory: 1 }]) {
      expect(() => createReport(template, data, {
        resolveSubreportTemplate: () => result as never,
      })).toThrow(/resolveSubreportTemplate.*items/)
    }
  })

  it('retains null as the explicit unresolved result', () => {
    const options = { resolveSubreportTemplate: () => null }
    expect(values(createReport(t, data, options))).toEqual([])
    expect(() => createReport({ ...t, layoutMode: 'flow' }, data, options)).toThrow('Cannot resolve flow subreport')
  })

  it('reads a caller-supplied return value in standalone expressions', () => {
    const context = { PAGE_NUMBER: 1, TOTAL_PAGES: 1, REPORT_COUNT: 1, COLUMN_NUMBER: 1,
      RETURN_VALUE: 123, format: formatValue, formatters: {} }
    expect(evaluateExpression('RETURN_VALUE', {}, {}, {}, context)).toBe(123)
    expect(evaluateExpression((_f, _v, _p, r) => r.RETURN_VALUE, {}, {}, {}, context)).toBe(123)
  })
})
