import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createReport, renderToPdf, getPdfPageCount, Font, TextMeasurer } from '../../src/index.js'
import type { BandDef, ReportTemplate, RenderNode, RenderDocument } from '../../src/index.js'

const fonts = new Map<string, TextMeasurer>()
beforeAll(() => {
  const bytes = readFileSync(new URL('../fixtures/fonts/NotoSansJP-Regular.otf', import.meta.url))
  fonts.set('jp', new TextMeasurer(Font.load(bytes.buffer as ArrayBuffer)))
})

const page = { width: 200, height: 80 }
const styles = [{ name: 'body', fontFamily: 'jp', fontSize: 10 }]
const box = { x: 0, y: 0, width: 180, height: 10 }
function field(expression: string, height = 10): BandDef {
  return { height, elements: [{ type: 'textField', ...box, height, expression }] }
}
function paragraph(width = 20): BandDef {
  return {
    height: 0,
    paragraph: {},
    elements: [
      {
        type: 'textField',
        x: 0,
        y: 0,
        width,
        height: 0,
        style: 'body',
        expression: 'field.body',
        lineSpacing: { type: 'fixed', value: 20 },
      },
    ],
  }
}
function child(name: string, x = 0): BandDef {
  return {
    height: 0,
    elements: [
      {
        type: 'subreport',
        x,
        y: 0,
        width: 150 - x,
        height: 0,
        templateExpression: "'" + name + "'",
        dataSourceExpression: 'field.rows',
        returnValues: [{ name: 'total', subreportVariable: 'total', calculation: 'nothing' }],
      },
    ],
  }
}
function placed(nodes: RenderNode[], x = 0, y = 0): { value: string; x: number; y: number }[] {
  const out = []
  for (const n of nodes) {
    if (n.type === 'group') out.push(...placed(n.children, x + n.x, y + n.y))
    if (n.type === 'text') out.push({ value: n.text, x: x + n.x, y: y + n.y })
  }
  return out
}
function values(doc: RenderDocument) {
  return doc.pages.map((p) => placed(p.children).map((t) => t.value))
}
function report(details: BandDef[], height = 80): ReportTemplate {
  return { layoutMode: 'flow', page: { ...page, height }, styles, bands: { details } }
}

describe('opt-in paragraph composition and live pagination', () => {
  it('matches the 09a50c8 public output for a paginated nested report without opt-in', () => {
    function row(expression: string): BandDef {
      return { height: 20, elements: [{ type: 'textField', x: 0, y: 0, width: 100, height: 20, expression }] }
    }
    function sub(name: string): BandDef {
      return {
        height: 10,
        elements: [
          {
            type: 'subreport',
            x: 5,
            y: 0,
            width: 150,
            height: 10,
            templateExpression: "'" + name + "'",
            dataSourceExpression: 'field.rows',
          },
        ],
      }
    }
    const root = { page, bands: { details: [sub('mid')], pageFooter: row('PAGE_NUMBER') } }
    const mid = { page, bands: { details: [sub('leaf')] } }
    const leaf = { page, bands: { details: [row('field.v')] } }
    const rows = [{ rows: [{ rows: [{ v: 1 }, { v: 2 }, { v: 3 }, { v: 4 }] }] }]
    const doc = createReport(
      root,
      { rows },
      { resolveSubreportTemplate: (name) => ({ template: name === 'mid' ? mid : leaf }) },
    )
    expect(doc.pages.length).toBe(2)
    expect(createHash('sha256').update(JSON.stringify(doc)).digest('hex')).toBe(
      'e8a08fa907f2b8bb528f2e7c89c53fd9f7b958891e8f748a5e5c74d17a375e55',
    )
  })

  it('honors a group page-number restart while retaining the physical total', () => {
    const tpl = report([paragraph()], 40)
    tpl.groups = [{ name: 'key', expression: 'field.key', startNewPage: true, resetPageNumber: true }]
    tpl.bands.pageFooter = field('`P${PAGE_NUMBER}/${TOTAL_PAGES}`', 20)
    const rows = [
      { key: 'A', body: '東京' },
      { key: 'A', body: '大阪' },
      { key: 'B', body: '京都' },
    ]
    expect(values(createReport(tpl, { rows }, fonts))).toEqual([
      ['東京', 'P1/3'],
      ['大阪', 'P2/3'],
      ['京都', 'P1/3'],
    ])
  })

  it('keeps the default render tree identical for a template without opt-in', () => {
    const tpl = report([paragraph(40)])
    delete tpl.layoutMode
    const rows = [{ body: '東京都大阪市京都市' }]
    const before = createReport(tpl, { rows }, fonts)
    delete tpl.bands.details![0]!.paragraph
    expect(createReport(tpl, { rows }, fonts)).toStrictEqual(before)
  })

  it('balances the whole paragraph and leaves each paragraph end unjustified', () => {
    const band = paragraph(40)
    Object.assign(band.elements![0]!, { hAlign: 'justify' })
    const doc = createReport(report([band], 120), { rows: [{ body: '東京都大阪市京都市\u2029東京\n大阪' }] }, fonts)
    expect(values(doc)).toEqual([['東京都', '大阪市', '京都市', '東京', '大阪']])
    const groups = doc.pages[0]!.children
    for (const group of groups) {
      if (group.type !== 'group') throw new Error('Expected a paragraph')
      const last = group.children[group.children.length - 1]!
      if (last.type !== 'text') throw new Error('Expected a line')
      expect(last.letterSpacing).toBeUndefined()
      expect(Array.from(last.glyphRun!.advances)).toEqual(Array(last.text.length).fill(10))
    }
  })

  it('measures mixed sizes before breaking and includes each glyph exactly once', () => {
    const band = paragraph(70)
    Object.assign(band.elements![0]!, { markup: 'html' })
    const doc = createReport(report([band]), { rows: [{ body: '東京<font size="20">大阪</font>名古屋' }] }, fonts)
    const texts = placed(doc.pages[0]!.children)
    expect(texts.map((t) => t.value).join('')).toBe('東京大阪名古屋')
    expect(texts.at(-1)!.y).toBeGreaterThanOrEqual(20)
    for (const group of doc.pages[0]!.children) {
      if (group.type === 'group')
        for (const t of group.children) {
          if (t.type === 'text') expect(t.x + t.width!).toBeLessThanOrEqual(70)
        }
    }
  })

  it('honors both orphan and widow limits across exact and partial pages', () => {
    const body = '一二三四五六七八九十'
    for (const [height, expected] of [
      [80, [3, 2]],
      [100, [5]],
      [60, [3, 2]],
    ] as const) {
      const doc = createReport(report([paragraph()], height), { rows: [{ body }] }, fonts)
      expect(values(doc).map((p) => p.length)).toEqual(expected)
      expect(values(doc).flat().join('')).toBe(body)
    }
    const moved = createReport(report([field("'title'", 60), paragraph()]), { rows: [{ body: '一二三四' }] }, fonts)
    expect(values(moved)).toEqual([['title'], ['一二', '三四']])
  })

  it('keeps the root page context through two child levels and closes each group once', () => {
    const leaf: ReportTemplate = {
      page,
      styles,
      variables: [
        { name: 'subtotal', expression: 'field.price', calculation: 'sum', resetType: 'group', resetGroup: 'dept' },
        { name: 'total', expression: 'field.price', calculation: 'sum' },
      ],
      groups: [
        {
          name: 'dept',
          expression: 'field.dept',
          startNewPage: true,
          reprintHeaderOnEachPage: true,
          header: field('`G${field.dept}:${PAGE_NUMBER}/${TOTAL_PAGES}`'),
          footer: field('`sum=${vars.subtotal}`'),
        },
      ],
      bands: { details: [paragraph()] },
    }
    const middle: ReportTemplate = { page, bands: { details: [child('leaf', 4)] } }
    const root = report([child('middle', 3)])
    root.bands.pageFooter = field('`P${PAGE_NUMBER}`')
    root.bands.summary = field('`total=${vars.total}`')
    const doc = createReport(
      root,
      {
        rows: [
          {
            rows: [
              {
                rows: [
                  { dept: 'A', price: 5, body: '一二三四五六七八九十' },
                  { dept: 'B', price: 8, body: '東京大阪' },
                ],
              },
            ],
          },
        ],
      },
      { fontMap: fonts, resolveSubreportTemplate: (name) => ({ template: name === 'middle' ? middle : leaf }) },
    )
    expect(values(doc)).toEqual([
      ['GA:1/3', '一二', '三四', '五六', 'P1'],
      ['GA:2/3', '七八', '九十', 'sum=5', 'P2'],
      ['GB:3/3', '東京', '大阪', 'sum=8', 'total=13', 'P3'],
    ])
    for (const p of doc.pages)
      for (const t of placed(p.children)) {
        expect(t.y).toBeLessThan(80)
        if (t.value.length === 2 && !t.value.startsWith('P')) expect(t.x).toBe(7)
      }
  })

  it('resets child page and column sums and evaluates page fields at the physical break', () => {
    const deferred = field('`end=${vars.pg}`')
    Object.assign(deferred.elements![0]!, { evaluationTime: 'page' })
    const leaf: ReportTemplate = {
      page,
      variables: [
        { name: 'pg', calculation: 'sum', expression: 'field.price', resetType: 'page' },
        { name: 'col', calculation: 'sum', expression: 'field.price', resetType: 'column' },
      ],
      bands: { details: [field('`${PAGE_NUMBER}.${COLUMN_NUMBER}:${vars.pg}:${vars.col}`', 30), deferred] },
    }
    const root = report([child('leaf')], 40)
    root.columns = { count: 2, width: 100 }
    const doc = createReport(
      root,
      { rows: [{ rows: [{ price: 2 }, { price: 3 }, { price: 5 }] }] },
      { resolveSubreportTemplate: () => ({ template: leaf }) },
    )
    expect(values(doc)).toEqual([
      ['1.1:2:2', 'end=5', '1.2:5:3', 'end=5'],
      ['2.1:5:5', 'end=5'],
    ])
  })

  it('stops when the constraints cannot fit on a fresh page', () => {
    expect(() => createReport(report([paragraph()], 20), { rows: [{ body: '東京大阪京都' }] }, fonts)).toThrow(
      /widow/,
    )
  })

  it('re-evaluates the page for a paragraph moved before its first line', () => {
    const band = paragraph(100)
    Object.assign(band.elements![0]!, { expression: '`page=${PAGE_NUMBER}`' })
    const doc = createReport(report([field("'heading'", 75), band]), { rows: [{}] }, fonts)
    expect(values(doc)).toEqual([['heading'], ['page=2']])
  })

  it('counts one record only on the page where its paragraph starts', () => {
    const tpl = report([paragraph()])
    tpl.variables = [{ name: 'pg', resetType: 'page', expression: 'field.price', calculation: 'sum' }]
    tpl.bands.pageFooter = field('`sum=${vars.pg}`', 20)
    const rows = [
      { price: 17, body: '一二三四五六七八九十' },
      { price: 5, body: '大阪' },
    ]
    expect(values(createReport(tpl, { rows }, fonts))).toEqual([
      ['一二', '三四', '五六', 'sum=17'],
      ['七八', '九十', '大阪', 'sum=5'],
    ])
  })

  it('propagates explicit breaks and final totals through grandchildren including an empty child', () => {
    const pageBand = field('`last=${TOTAL_PAGES}`')
    Object.assign(pageBand.elements![0]!, { evaluationTime: 'report' })
    const leaf: ReportTemplate = {
      page,
      bands: {
        details: [
          field('`before=${PAGE_NUMBER}`'),
          { height: 0, elements: [{ ...box, height: 0, type: 'break', breakType: 'page' }] },
          field('`after=${PAGE_NUMBER}`'),
          pageBand,
        ],
        noData: field('`empty=${PAGE_NUMBER}/${TOTAL_PAGES}`'),
      },
    }
    const middle: ReportTemplate = { page, bands: { details: [child('leaf')] } }
    const root = report([child('middle'), { ...field("'end'"), startNewPage: true }])
    const rows = [{ rows: [{ rows: [{}] }, { rows: [] }] }]
    const doc = createReport(
      root,
      { rows },
      { resolveSubreportTemplate: (name) => ({ template: name === 'middle' ? middle : leaf }) },
    )
    expect(values(doc)).toEqual([['before=1'], ['after=2', 'last=3', 'empty=2/3'], ['end']])
  })

  it('preserves all table rows and the final footer around the exact header boundary', () => {
    for (const y of [0, 159, 160, 161, 179, 180, 181, 185, 200]) {
      const rows = Array.from({ length: 20 }, (_, i) => ({ v: 'R' + i }))
      const tpl = report(
        [
          {
            height: 0,
            elements: [
              {
                type: 'table',
                dataSourceExpression: 'field.items',
                x: 0,
                y,
                width: 180,
                height: 0,
                columns: [{ width: 180 }],
                headerRows: [{ height: 20, cells: [{ text: 'Header' }] }],
                detailRows: [{ height: 20, cells: [{ expression: 'field.v' }] }],
                footerRows: [{ height: 20, cells: [{ text: 'Footer' }] }],
              },
            ],
          },
        ],
        200,
      )
      const doc = createReport(tpl, { rows: [{ items: rows }] })
      const pages = values(doc)
      expect(pages.flat().filter((t) => t !== 'Header')).toEqual([...rows.map((r) => r.v), 'Footer'])
      for (const p of doc.pages) {
        for (const t of placed(p.children)) expect(t.y + 10).toBeLessThanOrEqual(200)
        const content = placed(p.children)
        if (content.length) {
          expect(content[0]!.value).toBe('Header')
          expect(content.length).toBeGreaterThan(1)
        }
      }
    }
  })

  it('checks line order, bounds and determinism for generated Japanese paragraphs', () => {
    for (let capacity = 3; capacity <= 7; capacity++) {
      for (let length = 1; length <= 17; length++) {
        const body = '東京大阪京都名古屋横浜札幌金沢福岡'.slice(0, length)
        const tpl = report([paragraph(10)], capacity * 20)
        const doc = createReport(tpl, { rows: [{ body }] }, fonts)
        expect(values(doc).flat().join('')).toBe(body)
        expect(values(createReport(tpl, { rows: [{ body }] }, fonts))).toEqual(values(doc))
        for (const p of doc.pages) {
          const lines = placed(p.children)
          if (length > 1) expect(lines.length).toBeGreaterThanOrEqual(2)
          for (let i = 0; i < lines.length; i++) {
            expect(lines[i]!.y).toBe(i * 20)
            expect(lines[i]!.y + 20).toBeLessThanOrEqual(p.height)
          }
        }
      }
    }
  })

  it('writes the same physical pages to PDF', () => {
    const doc = createReport(report([paragraph()]), { rows: [{ body: '一二三四五六七八九十' }] }, fonts)
    const bytes = renderToPdf(doc, { fonts: { jp: fonts.get('jp')!.font } })
    expect(getPdfPageCount(bytes)).toBe(2)
  })
  // Independent cases derived from CSS Fragmentation 3 sections 3.3 and 4.5.
  // https://www.w3.org/TR/css-break-3/#optimizing-breaks
  it.each([
    [4, 2, 20, 20, [20]],
    [4, 2, 20, 21, [19, 2]],
    [4, 2, 20, 22, [20, 2]],
    [4, 2, 20, 23, [20, 3]],
    [10, 20, 8, 8, [8]],
    [10, 20, 8, 9, [0, 9]],
  ] as const)(
    'checks %i orphans, %i widows, %i remaining and %i lines',
    (orphans, widows, available, count, expected) => {
      const band = paragraph(10)
      band.paragraph = { orphans, widows }
      const tpl = report([{ height: (30 - available) * 20 }, band], 600)
      const doc = createReport(tpl, { rows: [{ body: '字'.repeat(count) }] }, fonts)
      expect(values(doc).map((lines) => lines.length)).toEqual(expected)
    },
  )

  it('keeps opening and closing punctuation with its Japanese text', () => {
    const body = '東京「大阪」京都。'
    const doc = createReport(report([paragraph(40)], 120), { rows: [{ body }] }, fonts)
    const lines = values(doc).flat()
    expect(lines.join('')).toBe(body)
    for (const line of lines) {
      expect(line).not.toMatch(/^([」、。])/)
      expect(line).not.toMatch(/「$/)
    }
  })

  it.skipIf(!existsSync('/opt/homebrew/bin/pdftoppm'))(
    'matches an independently positioned two-page reference at 144 dpi',
    () => {
      const template = report([child('mid')])
      const mid = { page, bands: { details: [child('leaf')] } }
      const leaf = { page, styles, bands: { details: [paragraph()] } }
      const rows = [{ rows: [{ rows: [{ body: '一二三四五六七八九十' }] }] }]
      const actual = createReport(
        template,
        { rows },
        {
          fontMap: fonts,
          resolveSubreportTemplate: (name) => ({ template: name === 'mid' ? mid : leaf }),
        },
      )
      const reference: RenderDocument = {
        pages: [
          ['一二', '三四', '五六'],
          ['七八', '九十'],
        ].map((lines) => ({
          ...page,
          children: lines.map((text, i) => ({
            type: 'text',
            text,
            x: 0,
            y: i * 20,
            fontId: 'jp',
            fontSize: 10,
            color: '#000000',
          })),
        })),
      }
      function raster(doc: RenderDocument): Buffer {
        const input = renderToPdf(doc, { fonts: { jp: fonts.get('jp')!.font } })
        return execFileSync('/opt/homebrew/bin/pdftoppm', ['-r', '144', '-'], { input })
      }
      const expected = raster(reference)
      expect(expected.length).toBeGreaterThan(380000)
      expect(raster(actual).equals(expected)).toBe(true)
    },
  )

  it('flows a grandchild invoice with page totals and group subtotals', () => {
    const invoice: ReportTemplate = {
      page,
      variables: [
        { name: 'pg', expression: 'field.price', calculation: 'sum', resetType: 'page' },
        { name: 'subtotal', expression: 'field.price', calculation: 'sum', resetType: 'group', resetGroup: 'dept' },
        { name: 'total', expression: 'field.price', calculation: 'sum' },
      ],
      groups: [
        {
          name: 'dept',
          expression: 'field.dept',
          startNewPage: true,
          reprintHeaderOnEachPage: true,
          header: field('`dept=${field.dept}`'),
          footer: field('`subtotal=${vars.subtotal}`'),
        },
      ],
      bands: {
        details: [
          field('`${REPORT_COUNT}:${field.price}`', 20),
          {
            height: 10,
            elements: [{ type: 'textField', ...box, expression: '`page=${vars.pg}`', evaluationTime: 'page' }],
          },
        ],
      },
    }
    const root = report([child('mid')], 90)
    root.bands.pageFooter = field('`${PAGE_NUMBER}/${TOTAL_PAGES}`')
    root.bands.summary = field('`total=${vars.total}`')
    const mid = { page, bands: { details: [child('invoice')] } }
    const rows = [
      {
        rows: [
          {
            rows: [
              { dept: 'A', price: 130 },
              { dept: 'A', price: 270 },
              { dept: 'A', price: 50 },
              { dept: 'B', price: 99 },
            ],
          },
        ],
      },
    ]
    const doc = createReport(
      root,
      { rows },
      { resolveSubreportTemplate: (name) => ({ template: name === 'mid' ? mid : invoice }) },
    )
    expect(values(doc)).toEqual([
      ['dept=A', '1:130', 'page=400', '2:270', 'page=400', '1/3'],
      ['dept=A', '3:50', 'page=50', 'subtotal=450', '2/3'],
      ['dept=B', '4:99', 'page=99', 'subtotal=99', 'total=549', '3/3'],
    ])
  })

  it('moves a whole variable-height group to a fresh page when it fits there', () => {
    const tpl = report([paragraph()])
    tpl.bands.title = field("'title'", 40)
    tpl.groups = [{ name: 'g', expression: 'field.key', keepTogether: true, header: field("'heading'") }]
    const doc = createReport(
      tpl,
      {
        rows: [
          { key: 'x', body: '東京' },
          { key: 'x', body: '大阪京都' },
        ],
      },
      fonts,
    )
    expect(values(doc)).toEqual([['title'], ['heading', '東京', '大阪', '京都']])
  })

  it('reserves a nested bottom subtotal above the physical footer and prevents overlap', () => {
    const leaf: ReportTemplate = {
      page,
      variables: [
        { name: 'v', calculation: 'sum', expression: 'field.price', resetType: 'group', resetGroup: 'g' },
      ],
      groups: [
        { name: 'g', expression: 'field.group', footerPosition: 'stackAtBottom', footer: field('`sum=${vars.v}`') },
      ],
      bands: { details: [field("'item'", 40)] },
    }
    const root = report([child('leaf'), field("'next'", 30)])
    root.bands.pageFooter = field('`P${PAGE_NUMBER}`')
    const doc = createReport(
      root,
      { rows: [{ rows: [{ group: 'x', price: 55 }] }] },
      { resolveSubreportTemplate: () => ({ template: leaf }) },
    )
    expect(values(doc)).toEqual([
      ['item', 'sum=55', 'P1'],
      ['next', 'P2'],
    ])
    expect(placed(doc.pages[0]!.children).map((t) => t.y)).toEqual([0, 60, 70])
  })

  it('uses the root column offset and page counter throughout a child paragraph', () => {
    const leaf = { page, styles, bands: { details: [paragraph()] } }
    const root = report([child('leaf', 3)], 40)
    root.columns = { count: 2, width: 90, spacing: 10 }
    const rows = [{ rows: [{ body: '一二三四五六七八九十十一' }] }]
    const doc = createReport(
      root,
      { rows },
      { fontMap: fonts, resolveSubreportTemplate: () => ({ template: leaf }) },
    )
    expect(values(doc)).toEqual([
      ['一二', '三四', '五六', '七八'],
      ['九十', '十一'],
    ])
    expect(placed(doc.pages[0]!.children).map((t) => t.x)).toEqual([3, 3, 103, 103])
  })
})
