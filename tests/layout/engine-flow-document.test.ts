import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { Font, TextMeasurer, createReport, createReportBook, preflight, renderToPdf, getPdfPageCount } from '../../src/index.js'
import type {
  BandDef,
  ElementDef,
  RenderDocument,
  RenderNode,
  ReportTemplate,
  TextFieldDef,
} from '../../src/index.js'

const font = Font.load(
  readFileSync(new URL('../fixtures/fonts/NotoSansJP-Regular.otf', import.meta.url)).buffer as ArrayBuffer,
)
const fontMap = new Map([['jp', new TextMeasurer(font)]])
const page = { width: 200, height: 80 }
const styles = [{ name: 'body', fontFamily: 'jp', fontSize: 10 }]
function make(details: BandDef[], height = 80): ReportTemplate {
  return { layoutMode: 'flow', page: { ...page, height }, styles, bands: { details } }
}
function field(expression: string, height = 20, width = 90): TextFieldDef {
  return { type: 'textField', expression, x: 0, y: 0, width, height }
}
function fixed(expression: string, height = 20): BandDef {
  return { height, elements: [field(expression, height)] }
}
function paragraph(width: number, extra: Partial<TextFieldDef> = {}): BandDef {
  return {
    height: 0,
    paragraph: {},
    elements: [
      {
        ...field('field.text', 0, width),
        lineSpacing: { type: 'fixed', value: 20 },
        style: 'body',
        ...extra,
      },
    ],
  }
}
function sub(key: string, x = 0, y = 0): ElementDef {
  return {
    type: 'subreport',
    x,
    y,
    width: 90,
    height: 0,
    templateExpression: "'" + key + "'",
    dataSourceExpression: 'field.' + key,
  }
}
function place(nodes: RenderNode[], x = 0, y = 0): { text: string; x: number; y: number }[] {
  const out = []
  for (const n of nodes) {
    if (n.type === 'group') out.push(...place(n.children, x + n.x, y + n.y))
    if (n.type === 'text') out.push({ text: n.text, x: x + n.x, y: y + n.y })
  }
  return out
}
function text(doc: RenderDocument) {
  return doc.pages.map((p) => place(p.children).map((n) => n.text))
}
function one(tpl: ReportTemplate, value: string) {
  return createReport(tpl, { rows: [{ text: value }] }, { fontMap })
}

describe('independent layout references', () => {
  it('reproduces the 14 line, four column widow/orphan distribution', () => {
    const b = paragraph(10)
    b.paragraph = { orphans: 2, widows: 6 }
    const tpl = make([b], 120)
    tpl.columns = { count: 4, width: 50 }
    const doc = one(tpl, '一二三四五六七八九十百千万億')
    expect(doc.pages.length).toBe(1)
    const items = place(doc.pages[0]!.children)
    expect([0, 50, 100, 150].map((x) => items.filter((t) => t.x === x).length)).toEqual([6, 2, 6, 0])
  })
  it('splits five 20pt boxes into a 60pt and 40pt fragment', () => {
    const doc = one(make([paragraph(10)], 60), '一二三四五')
    expect(doc.pages.map((p) => p.children.map((n) => n.type === 'group' && n.height))).toEqual([[60], [40]])
  })
  it('matches the physical positions of all bands in the three-group reference', () => {
    const tpl = make([fixed('field.i', 25)])
    tpl.page = { width: 595, height: 842, margins: { left: 40, right: 40, top: 50, bottom: 50 } }
    tpl.bands.title = fixed("'title'", 130)
    tpl.groups = ['a', 'b', 'c'].map((name, i) => ({
      name,
      expression: 'field.key',
      header: fixed("'H'", 40),
      footer: fixed("'F'", 40),
      minHeightToStartNewPage: i === 0 ? 60 : undefined,
    }))
    const rows = Array.from({ length: 25 }, (_, i) => ({ i: i + 1, key: Math.floor(i / 5) }))
    const doc = createReport(tpl, { rows })
    expect(doc.pages.map((p) => place(p.children).map((t) => t.y))).toEqual([
      [50, 180, 220, 260, 300, 325, 350, 375, 400, 425, 465, 505, 545, 585, 625, 665, 690, 715, 740, 765],
      [50, 90, 130, 170, 210, 250, 290, 315, 340, 365, 390, 415, 455, 495, 535, 575, 615, 655, 680, 705, 730, 755],
      [50, 90, 130, 170, 210, 250, 290, 315, 340, 365, 390, 415, 455, 495],
    ])
  })
})

describe('flow composition', () => {
  it('keeps peers in the same band and follows the longest lane', () => {
    const root = make(
      [
        {
          height: 0,
          elements: [field("'top'", 10), sub('a', 0, 10), sub('b', 100, 10), { ...field("'bottom'", 10), y: 11 }],
        },
      ],
      90,
    )
    root.bands.pageFooter = fixed('`F${PAGE_NUMBER}`', 10)
    const leaf = make([fixed('`${field.v}/${PAGE_NUMBER}/${TOTAL_PAGES}`')])
    const rows = [
      {
        a: Array.from({ length: 9 }, (_, i) => ({ v: 'a' + i })),
        b: Array.from({ length: 7 }, (_, i) => ({ v: 'b' + i })),
      },
    ]
    const doc = createReport(root, { rows }, { resolveSubreportTemplate: () => ({ template: leaf }) })
    expect(doc.pages.length).toBe(3)
    const all = doc.pages.flatMap((p) => place(p.children))
    expect(all.filter((t) => t.text.startsWith('F')).map((t) => t.text)).toEqual(['F1', 'F2', 'F3'])
    expect(all.find((t) => t.text === 'b0/1/3')).toMatchObject({ x: 100, y: 10 })
    expect(all.find((t) => t.text === 'b3/2/3')).toMatchObject({ x: 100, y: 0 })
    expect(all.find((t) => t.text === 'bottom')!.y).toBeGreaterThanOrEqual(40)
    expect(all.filter((t) => /^[ab]\d/.test(t.text))).toHaveLength(16)
  })
  it('keeps child and grandchild state across generated column, page and group boundaries', () => {
    for (const depth of [1, 2, 3, 5, 10])
      for (const count of [1, 2, 3, 7, 12])
        for (const columns of [1, 2]) {
          let rows: Record<string, unknown>[] = Array.from({ length: count }, (_, i) => ({
            v: i + 1,
            g: Math.floor(i / 3),
          }))
          const leaf = make([fixed('`R${REPORT_COUNT}=${field.v}`', 14)])
          leaf.groups = [
            {
              name: 'g',
              expression: 'field.g',
              header: fixed("'H'", 9),
              footer: fixed('`S${vars.g}`', 9),
              reprintHeaderOnEachPage: true,
            },
          ]
          leaf.variables = [
            { name: 'g', resetType: 'group', resetGroup: 'g', expression: 'field.v', calculation: 'sum' },
          ]
          const branch = make([{ height: 0, elements: [sub('items')] }])
          for (let i = 0; i < depth; i++) rows = [{ items: rows }]
          const root = {
            ...branch,
            columns: { count: columns, width: 95 },
            bands: { ...branch.bands, pageFooter: fixed('`P${PAGE_NUMBER}/${TOTAL_PAGES}`', 10) },
          }
          let level = 0
          const doc = createReport(
            root,
            { rows },
            { resolveSubreportTemplate: () => ({ template: ++level === depth ? leaf : branch }) },
          )
          const out = text(doc).flat()
          expect(out.filter((t) => t.startsWith('R'))).toEqual(
            Array.from({ length: count }, (_, i) => 'R' + (i + 1) + '=' + (i + 1)),
          )
          expect(out.filter((t) => t.startsWith('P'))).toEqual(
            doc.pages.map((_, i) => 'P' + (i + 1) + '/' + doc.pages.length),
          )
          const sums: number[] = []
          for (let i = 1; i <= count; i++) {
            const g = Math.floor((i - 1) / 3)
            sums[g] = (sums[g] ?? 0) + i
          }
          expect(out.filter((t) => t.startsWith('S'))).toEqual(sums.map((s) => 'S' + s))
        }
  })
  it('continues the text of a tall merged cell without hidden duplicates', () => {
    const t = make(
      [
        {
          height: 0,
          elements: [
            {
              type: 'table',
              x: 0,
              y: 0,
              width: 80,
              height: 0,
              columns: [{ width: 24 }, { width: 56 }],
              headerRows: [{ height: 16, cells: [{ text: 'H', colSpan: 2 }] }],
              detailRows: [
                {
                  height: 20,
                  cells: [{ rowSpan: 2, expression: 'field.text', fontId: 'jp', fontSize: 10 }, { text: 'A' }],
                },
                { height: 20, cells: [{ text: 'B' }] },
              ],
              footerRows: [{ height: 15, cells: [{ text: 'F', colSpan: 2 }] }],
            },
          ],
        },
      ],
      75,
    )
    const source = '一二三四五六七八九十'.repeat(4)
    const doc = one(t, source)
    expect(doc.pages.length).toBeGreaterThan(2)
    const all = text(doc).flat()
    expect(all.filter((s) => s === 'H')).toHaveLength(doc.pages.length)
    expect(all.filter((s) => s === 'A' || s === 'B' || s === 'F')).toEqual(['A', 'B', 'F'])
    expect(all.filter((s) => !/^[A-Z]$/.test(s)).join('')).toBe(source)
    expect(preflight(doc).filter((i) => i.code === 'outside-page' || i.code === 'clipped')).toEqual([])
  })

  it('keeps a single line and its footnote on the same page, above the footer', () => {
    const b = paragraph(60)
    b.paragraph = { footnote: fixed("'note'", 15) }
    const tpl = make([fixed("'prior'", 50), b])
    tpl.bands.pageFooter = fixed("'foot'", 10)
    const doc = one(tpl, '脚注')
    expect(text(doc)).toEqual([
      ['prior', 'foot'],
      ['note', '脚注', 'foot'],
    ])
    expect(place(doc.pages[1]!.children).find((n) => n.text === 'note')!.y).toBe(55)
  })

  it('wraps a figure and resumes full line width', () => {
    const b = paragraph(60)
    b.paragraph = {
      float: { side: 'left', gap: 10, element: { type: 'rectangle', x: 0, y: 0, width: 20, height: 40 } },
    }
    const doc = one(make([b]), '一二三四五六七八九十百千')
    const items = place(doc.pages[0]!.children)
    expect(items.map((n) => n.x)).toEqual([30, 40, 50, 30, 40, 50, 0, 10, 20, 30, 40, 50])
  })

  it('breaks between paired readings without detaching either reading', () => {
    const b = paragraph(15, { markup: 'html' })
    const doc = one(make([b]), '<ruby><rb>東</rb><rt>とう</rt><rb>京</rb><rt>きょう</rt></ruby>')
    const items = place(doc.pages[0]!.children)
    expect(items.map(n => n.text)).toEqual(['東', 'とう', '京', 'きょう'])
    expect(items[2]!.y - items[0]!.y).toBe(20)
    expect(items[3]!.y - items[1]!.y).toBe(20)
  })

  it.each(['left', 'right'] as const)('wraps each line around a %s triangular figure', side => {
    const b = paragraph(60)
    const x = side === 'left' ? 0 : 40
    b.paragraph = { float: { side, element: { type: 'rectangle', x: 0, y: 0, width: 40, height: 40 },
      contour: [{ x, y: 0 }, { x: 40 - x, y: 0 }, { x, y: 40 }] } }
    const items = place(one(make([b]), '一二三四五六七八九十百千').pages[0]!.children)
    expect(items.map(n => n.x)).toEqual([...(x ? [0, 10, 0, 10, 20, 30] : [40, 50, 20, 30, 40, 50]), 0, 10, 20, 30, 40, 50])
    b.paragraph.float!.contour![1]!.x = 50
    expect(() => one(make([b]), '文')).toThrow('Invalid float contour')
  })

  it('continues a paragraph footnote above each footer without losing the following body', () => {
    const b = paragraph(60)
    const note = paragraph(10, { expression: "'一二三四五六七八九'" })
    note.paragraph = { orphans: 2, widows: 2 }
    b.paragraph = { footnote: note }
    const tpl = make([b, fixed("'next'")], 90)
    tpl.bands.pageFooter = fixed("'foot'", 10)
    const doc = one(tpl, '本文')
    expect(doc.pages).toHaveLength(3)
    const matches = doc.pages.map(p => place(p.children).filter(n => '一二三四五六七八九'.includes(n.text)))
    expect(matches.map(page => page.map(n => n.text).join(''))).toEqual(['一二三', '四五六七', '八九'])
    expect(text(doc).map(lines => lines.at(-1))).toEqual(['foot', 'foot', 'foot'])
    expect(text(doc)[2]).toContain('next')
    expect(preflight(doc).filter(i => i.code === 'outside-page' || i.code === 'clipped')).toEqual([])
  })

  it('continues body and notes together when both span multiple pages', () => {
    const b = paragraph(10)
    b.paragraph = { footnote: paragraph(10, { expression: "'一二三四五六'" }) }
    const doc = one(make([b], 80), '甲乙丙丁戊己')
    expect(doc.pages.map(page => place(page.children).sort((a, b) => a.y - b.y).map(n => n.text).join('')))
      .toEqual(['甲乙一二', '丙丁三四', '戊己五六'])
  })

  it('preserves outer decoration across ruby and omits pronunciation delimiters', () => {
    const b = paragraph(90, { markup: 'html' })
    const doc = one(make([b]), '<b>前<ruby><rb>東</rb><rp>（</rp><rt>とう</rt><rp>）</rp></ruby>後</b>外')
    const nodes = doc.pages[0]!.children.flatMap(n => n.type === 'group' ? n.children : [n])
    expect(nodes.flatMap(n => n.type === 'text' ? [[n.text, !!n.bold]] : []))
      .toEqual([['前', true], ['東', true], ['とう', true], ['後', true], ['外', false]])
  })

  it('places vertical ruby, horizontal digits and double-line notes', () => {
    const b = paragraph(120, { height: 60, markup: 'html' })
    const tpl = make([b])
    tpl.styles = [{ ...styles[0]!, writingMode: 'vertical-rl' }]
    const doc = one(tpl, '<ruby><rb>文書</rb><rt>ぶんしょ</rt></ruby><tcy>12</tcy><warichu>東京大阪</warichu>')
    const items = place(doc.pages[0]!.children)
    expect(items.map((i) => i.text)).toEqual(['文書', 'ぶんしょ', '12', '東京', '大阪'])
    expect(items[1]!.x).toBeGreaterThan(items[0]!.x)
    expect(items[3]!.x).toBeGreaterThan(items[4]!.x)
    expect(getPdfPageCount(renderToPdf(doc, { fonts: { jp: font } }))).toBe(1)
  })

  it('applies Japanese spacing and hanging punctuation and keeps tab stops', () => {
    const b = paragraph(30)
    b.paragraph = { japanese: true, hangingPunctuation: true }
    const tpl = make([b])
    expect(text(one(tpl, '東京駅。'))).toEqual([['東', '京', '駅', '。']])
    const items = place(one(tpl, '東A').pages[0]!.children)
    expect(items[1]!.x).toBeCloseTo(12.5)
    const tab = paragraph(100, { tabStops: [{ position: 55 }], markup: 'html' })
    expect(place(one(make([tab]), '東\t<sup>京</sup>').pages[0]!.children)[1]!.x).toBe(55)
  })

  it('recomposes forward references and rejects missing targets', () => {
    const ref = paragraph(100, { type: 'textField', expression: "'第{{page:dest}}頁／{{pages}}'" })
    const target = paragraph(60, { anchorName: 'dest' })
    target.startNewPage = true
    const tpl = make([ref, target])
    tpl.reflow = {}
    expect(text(one(tpl, '本文'))).toEqual([['第2頁／2'], ['本文']])
    tpl.bands.details = [ref]
    expect(() => one(tpl, '本文')).toThrow(/Unresolved/)
  })
  it('reports clipped, overlapping, mismatched and off-page text with paths', () => {
    const a = {
      type: 'text' as const,
      x: 0,
      y: 0,
      width: 22,
      fontSize: 10,
      fontId: 'jp',
      color: '#000000',
      text: '東京',
    }
    const doc: RenderDocument = {
      pages: [
        {
          width: 30,
          height: 20,
          children: [
            { type: 'group', x: 5, y: 0, width: 10, height: 10, clip: true, children: [a] },
            { ...a, x: 15, y: 2 },
          ],
        },
      ],
    }
    expect(preflight(doc, { fontMap, minFontSize: 11, expectedText: ['東京'] }).map((i) => i.code)).toEqual([
      'small-text',
      'clipped',
      'small-text',
      'outside-page',
      'overlap',
      'content-mismatch',
    ])
  })
  it('matches the half-em gap reduction between consecutive Japanese closing marks', () => {
    const b = paragraph(90)
    b.paragraph = { japanese: true }
    const doc = one(make([b]), '「東京。」')
    expect(preflight(doc, { fontMap })).toEqual([])
    const chars = place(doc.pages[0]!.children)
    expect(chars.map((t) => t.x)).toEqual([0, 10, 20, 30, 35])
  })
  it('keeps linked heading and variable-length paragraph together', () => {
    const tpl = make([fixed("'first'", 40), { ...fixed("'heading'", 20), keepWithNext: true }, paragraph(20)])
    expect(text(one(tpl, '東京大阪'))).toEqual([['first'], ['heading', '東京', '大阪']])
  })
  it('does not double-finalize the parent on an explicit break in a second lane', () => {
    const a = make([fixed('field.v', 25)])
    const b = make([
      fixed("'before'", 10),
      { height: 0, elements: [{ type: 'break', x: 0, y: 0, width: 0, height: 0, breakType: 'page' }] },
      fixed("'after'", 10),
    ])
    const root = make([{ height: 0, elements: [sub('a'), sub('b', 100)] }])
    root.bands.pageFooter = fixed('`foot${PAGE_NUMBER}`', 10)
    const rows = [{ a: [{ v: 1 }, { v: 2 }, { v: 3 }], b: [{}] }]
    const doc = createReport(root, { rows }, { resolveSubreportTemplate: (k) => ({ template: k === 'a' ? a : b }) })
    expect(doc.pages).toHaveLength(2)
    expect(
      text(doc)
        .flat()
        .filter((t) => t.startsWith('foot')),
    ).toEqual(['foot1', 'foot2'])
    expect(place(doc.pages[1]!.children).find((t) => t.text === 'after')).toEqual({ text: 'after', x: 100, y: 0 })
  })
  it('uses one source read per measured table cell as the number of pages grows', () => {
    let reads = 0
    const rows = Array.from({ length: 720 }, (_, i) => ({
      get v() {
        reads++
        return String(i)
      },
    }))
    const tpl = make([], 200)
    tpl.bands.title = {
      height: 0,
      elements: [
        {
          type: 'table',
          x: 0,
          y: 0,
          width: 90,
          height: 0,
          columns: [{ width: 90, style: { fontId: 'jp', fontSize: 10 } }],
          headerRows: [{ height: 20, cells: [{ text: 'H' }] }],
          detailRows: [{ height: 20, cells: [{ expression: 'field.v' }] }],
        },
      ],
    }
    const doc = createReport(tpl, { rows }, fontMap)
    expect(doc.pages.length).toBe(80)
    expect(reads).toBe(rows.length)
    expect(
      text(doc)
        .flat()
        .filter((t) => t !== 'H'),
    ).toEqual(Array.from({ length: 720 }, (_, i) => String(i)))
  })
  it('retains physical positions during horizontal record flow', () => {
    const tpl = make([paragraph(40)], 40)
    tpl.columns = { count: 2, width: 90, spacing: 10, printOrder: 'horizontal' }
    const rows = ['東京', '大阪', '静岡', '長野', '青森', '神戸'].map((text) => ({ text }))
    const doc = createReport(tpl, { rows }, fontMap)
    expect(doc.pages.map((p) => place(p.children).map((t) => [t.x, t.y]))).toEqual([
      [
        [0, 0],
        [100, 0],
        [0, 20],
        [100, 20],
      ],
      [
        [0, 0],
        [100, 0],
      ],
    ])
  })
  it('fits auto-sized columns and constrains the widest field', () => {
    const band: BandDef = {
      height: 0,
      elements: [
        {
          type: 'table',
          autoWidth: true,
          x: 0,
          y: 0,
          width: 120,
          height: 0,
          columns: [
            { width: 1, minWidth: 30, style: { fontId: 'jp' } },
            { width: 1, maxWidth: 80, style: { fontId: 'jp' } },
          ],
          detailRows: [{ height: 20, cells: [{ text: '円' }, { expression: 'field.text' }] }],
        },
      ],
    }
    const doc = one(make([band]), '東京都千代田区大手町')
    expect(place(doc.pages[0]!.children).map((t) => t.x)).toEqual([2, 42, 42])
  })
  it('exposes missing glyphs, unmeasured runs and text overflow', () => {
    const a = {
      type: 'text' as const,
      x: 0,
      y: 0,
      width: 5,
      fontSize: 10,
      fontId: 'jp',
      color: '#000000',
      text: '東京',
    }
    const doc: RenderDocument = {
      pages: [{ ...page, children: [a, { ...a, text: '\u{10ffff}', y: 20 }, { ...a, fontId: 'absent', y: 40 }] }],
    }
    const codes = preflight(doc, { fontMap }).map((i) => i.code)
    expect(codes).toContain('missing-glyph')
    expect(codes).toContain('unmeasured')
    expect(codes).toContain('text-overflow')
  })
  it('reflows a two-digit target into a second line, including the added page', () => {
    const ref = paragraph(20, { expression: "'参{{page:dest}}'" })
    const last = paragraph(40, { anchorName: 'dest' })
    const tpl = make([ref, ...Array.from({ length: 8 }, () => fixed("'x'", 20)), last], 20)
    tpl.reflow = {}
    ref.paragraph = { orphans: 1, widows: 1 }
    const doc = one(tpl, '章')
    expect(doc.pages.length).toBe(11)
    expect(text(doc).slice(0, 2).flat().join('')).toBe('参11')
    expect(doc.anchors!.get('dest')!.pageIndex).toBe(10)
  })
})

describe('physical page boundaries shared by flow reports', () => {
  it('keeps disjoint footnotes at the same bottom, including inside a nested report', () => {
    const lane = paragraph(10)
    lane.paragraph = { orphans: 1, widows: 1, footnote: fixed("'note'", 30) }
    const leaf = make([lane])
    const parallel = make([{ height: 0, elements: [sub('a'), sub('b', 100)] }, fixed("'next'", 10)])
    const root = make([{ height: 0, elements: [{ ...sub('items'), width: 200 }] }], 90)
    root.bands.pageFooter = fixed("'footer'", 10)
    const rows = [{ items: [{ a: [{ text: '一二' }], b: [{ text: '天地' }] }] }]
    const doc = createReport(root, { rows }, {
      fontMap, resolveSubreportTemplate: (id) => ({ template: id === 'items' ? parallel : leaf }),
    })
    expect(doc.pages).toHaveLength(1)
    expect(place(doc.pages[0]!.children).map((t) => [t.text, t.x, t.y])).toEqual([
      ['note', 0, 50], ['一', 0, 0], ['二', 0, 20],
      ['note', 100, 50], ['天', 100, 0], ['地', 100, 20], ['next', 0, 40], ['footer', 0, 80],
    ])
  })

  it('does not reserve or print a conditional footnote that is hidden', () => {
    const band = paragraph(10)
    band.paragraph = { footnote: { ...fixed("'hidden'", 30), printWhenExpression: 'false' } }
    expect(text(one(make([band]), '一二三四'))).toEqual([['一', '二', '三', '四']])
  })

  it('retains reservations when another lane ends lower on a replayed page', () => {
    const left = make([fixed('field.v')])
    left.groups = [{ name: 'g', expression: "'g'", footerPosition: 'stackAtBottom', footer: fixed("'sum'") }]
    const right = make([fixed('field.v')])
    const root = make([{ height: 0, elements: [sub('a'), sub('b', 100)] }, fixed("'next'", 10)], 90)
    root.bands.pageFooter = fixed('`F${PAGE_NUMBER}/${TOTAL_PAGES}`', 10)
    const rows = [{
      a: Array.from({ length: 6 }, (_, i) => ({ v: 'a' + i })),
      b: Array.from({ length: 7 }, (_, i) => ({ v: 'b' + i })),
    }]
    const doc = createReport(root, { rows }, { resolveSubreportTemplate: (id) => ({ template: id === 'a' ? left : right }) })
    expect(text(doc)).toEqual([
      ['a0', 'a1', 'a2', 'a3', 'F1/3', 'b0', 'b1', 'b2', 'b3'],
      ['a4', 'a5', 'sum', 'b4', 'b5', 'b6', 'F2/3'],
      ['next', 'F3/3'],
    ])
  })

  it('keeps a taller last footer clear of a visible bottom subtotal and skips hidden subtotals', () => {
    const root = make([fixed('field.v')], 90)
    root.bands.pageFooter = fixed("'footer'", 10)
    root.bands.lastPageFooter = fixed("'last'", 30)
    root.groups = [{
      name: 'g', expression: "'g'", footerPosition: 'stackAtBottom',
      footer: { ...fixed("'sum'"), printWhenExpression: 'field.show' },
    }]
    for (const show of [true, false]) {
      const doc = createReport(root, { rows: [{ v: 'row', show }] })
      expect(text(doc)).toEqual(show ? [['row', 'sum', 'footer'], ['last']] : [['row', 'last']])
    }
  })

  it('preserves the horizontal parent column on child group changes and page continuations', () => {
    const root = make([{ height: 0, elements: [sub('items')] }], 90)
    root.columns = { count: 2, width: 90, spacing: 10, printOrder: 'horizontal' }
    root.bands.pageHeader = fixed("'page'", 10)
    root.bands.pageFooter = fixed('`P${PAGE_NUMBER}/${TOTAL_PAGES}`', 10)
    const child = make([fixed('`${field.v}:${COLUMN_NUMBER}:${vars.s}`')])
    child.groups = [{ name: 'g', expression: 'field.g', reprintHeaderOnEachPage: true, header: fixed("'H'", 10) }]
    child.variables = [{ name: 's', calculation: 'sum', expression: 'field.v', resetType: 'page' }]
    const rows = [{ items: [{ v: 1, g: 1 }] }, { items: [2, 3, 4, 5, 6].map((v) => ({ v, g: v === 6 ? 2 : 1 })) }]
    const doc = createReport(root, { rows }, { resolveSubreportTemplate: () => ({ template: child }) })
    expect(doc.pages.map((p) => place(p.children).map((t) => [t.text, t.x, t.y]))).toEqual([
      [['page', 0, 0], ['H', 0, 10], ['1:1:1', 0, 20], ['H', 100, 10],
        ['2:2:2', 100, 20], ['3:2:5', 100, 40], ['4:2:9', 100, 60], ['P1/2', 0, 80]],
      [['page', 0, 0], ['H', 100, 10], ['5:2:5', 100, 20], ['H', 100, 40], ['6:2:11', 100, 50], ['P2/2', 0, 80]],
    ])
  })

  it('charges split fixed bands to the page that receives their first content', () => {
    for (const splitType of ['stretch', 'immediate'] as const) {
      const root = make([{
        height: 120, splitType, elements: [field('field.v'), { ...field("'more'"), y: 100 }],
      }], 90)
      root.variables = [{ name: 's', calculation: 'sum', expression: 'field.v', resetType: 'page' }]
      root.bands.pageFooter = fixed('`S${vars.s}`', 10)
      expect(text(createReport(root, { rows: [{ v: 25 }] }))).toEqual([['25', 'S25'], ['more', 'S0']])
    }
  })

  it('rejects a repeated header that leaves no printable space for a detail', () => {
    const root = make([fixed("'row'")])
    root.groups = [{ name: 'g', expression: "'g'", header: fixed("'H'", 80), reprintHeaderOnEachPage: true }]
    expect(() => createReport(root, { rows: [{}] })).toThrow(/non-positive/)
  })

  it('emits the running header once when a title spans pages', () => {
    const root = make([fixed("'detail'")], 90)
    root.bands.title = paragraph(10, { expression: "'一二三四五六'" })
    root.bands.pageHeader = fixed("'header'", 10)
    expect(text(one(root, ''))).toEqual([['一', '二', '三', '四'], ['header', '五', '六', 'detail']])
  })

  it('preserves continuous book numbering through every reflow pass', () => {
    const template = make([fixed('`P${PAGE_NUMBER}`'), paragraph(60)])
    template.reflow = {}
    const part = { template, data: { rows: [{ text: '全{{pages}}頁' }] }, options: { fontMap } }
    const doc = createReportBook([part, part, part], { continuousPageNumbers: true })
    expect(text(doc)).toEqual([['P1', '全1頁'], ['P2', '全1頁'], ['P3', '全1頁']])
  })
})

describe('paragraph tab fields', () => {
  it('aligns decimal markers across runs and lines with different field lengths', () => {
    const tab = paragraph(140, { tabStops: [{ position: 65, alignment: 'decimal', alignOn: ':' }], markup: 'html' })
    const items = place(one(make([tab]), '東\t12:3\n西\t<sup>1</sup>:56').pages[0]!.children)
    const anchors = items.filter(t => t.text === ':')
    expect(anchors).toHaveLength(2)
    for (const t of anchors) expect(t.x).toBeCloseTo(65)
  })

  it('centers only the characters on the current line and aligns the next tab anew', () => {
    const tab = paragraph(65, { tabStops: [{ position: 50, alignment: 'center' }] })
    const items = place(one(make([tab]), '東\t一二三四五六').pages[0]!.children)
    expect(items.filter(t => t.y === items[0]!.y).map(t => t.x)).toEqual([0, 35, 45, 55])
    expect(items[4]!.x).toBe(0)
  })
})
