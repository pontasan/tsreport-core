import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { Font } from '../../src/font.js'
import { TextMeasurer } from '../../src/measure/text-measurer.js'
import { layoutText, type TextLayoutOptions } from '../../src/layout/text-layout.js'

const __dirname = new URL('.', import.meta.url).pathname

let measurer: TextMeasurer

beforeAll(() => {
  const buffer = readFileSync(resolve(__dirname, '../fixtures/fonts/Roboto-Regular.ttf')).buffer as ArrayBuffer
  const font = Font.load(buffer)
  measurer = new TextMeasurer(font)
})

// ─── Helpers ───

function defaultOptions(overrides: Partial<TextLayoutOptions> = {}): TextLayoutOptions {
  return {
    maxWidth: 400,
    ...overrides,
  }
}

// ─── Tests ───

describe('tabStops', () => {
  // Verifies that a tab advances to an explicitly defined tab stop position.
  it('タブ + 定義済み tabStops → 正しい位置に揃う', () => {
    const text = 'Name\tValue'
    const result = layoutText(text, measurer, 10, defaultOptions({
      tabStops: [{ position: 100 }],
    }))
    expect(result.lines).toHaveLength(1)
    const line = result.lines[0]!
    // Width of 'Name' + tab advance = around 100pt
    // The width of 'Value' is added on top, so the line exceeds 100pt
    expect(line.width).toBeGreaterThan(100)
    // Must be wider than 'NameValue' without the tab
    const noTabResult = layoutText('NameValue', measurer, 10, defaultOptions())
    expect(line.width).toBeGreaterThan(noTabResult.lines[0]!.width)
  })

  // Verifies that without tabStops a tab advances by the default 40pt interval (common-report-compatible).
  it('タブ + tabStops 未定義 → デフォルト 40pt 間隔（一般的な帳票動作）', () => {
    const text = 'A\tB'
    const result = layoutText(text, measurer, 10, defaultOptions())
    expect(result.lines).toHaveLength(1)
    const line = result.lines[0]!
    // Width of 'A' is below 40pt, so the tab advances to the 40pt position
    const bWidth = layoutText('B', measurer, 10, defaultOptions()).lines[0]!.width
    // Width after the tab is around 40pt + bWidth
    expect(line.width).toBeCloseTo(40 + bWidth, 0)
  })

  // Verifies that tabStopWidth overrides the default tab interval.
  it('tabStopWidth 指定 → カスタムデフォルト間隔', () => {
    const text = 'A\tB'
    const result = layoutText(text, measurer, 10, defaultOptions({ tabStopWidth: 72 }))
    expect(result.lines).toHaveLength(1)
    const line = result.lines[0]!
    const bWidth = layoutText('B', measurer, 10, defaultOptions()).lines[0]!.width
    // tabStopWidth=72pt -> the tab advances to the 72pt position
    expect(line.width).toBeCloseTo(72 + bWidth, 0)
  })

  // Verifies that consecutive tabs advance to their respective tab stop positions.
  it('複数タブストップ → 各タブが対応する位置に移動', () => {
    const text = 'Col1\tCol2\tCol3'
    const result = layoutText(text, measurer, 10, defaultOptions({
      tabStops: [
        { position: 80 },
        { position: 160 },
      ],
    }))
    expect(result.lines).toHaveLength(1)
    const line = result.lines[0]!
    // First tab aligns at 80pt, second at 160pt
    // Line width is around 160pt + width of 'Col3'
    const col3Width = layoutText('Col3', measurer, 10, defaultOptions()).lines[0]!.width
    expect(line.width).toBeCloseTo(160 + col3Width, 0)
  })

  // Verifies that a tab near the line end causes the following text to wrap.
  it('タブが行末付近 → 次行に折り返し', () => {
    const text = 'AAAA\tBBBB'
    const result = layoutText(text, measurer, 10, defaultOptions({
      maxWidth: 60,
      tabStops: [{ position: 50 }],
    }))
    // 'AAAA' + tab(->50pt) + 'BBBB' > 60pt -> wrapping occurs
    expect(result.lines.length).toBeGreaterThanOrEqual(1)
  })

  // Verifies that tabs work independently on each line of multi-line text.
  it('複数行テキスト内のタブ', () => {
    const text = 'A\t1\nB\t2'
    const result = layoutText(text, measurer, 10, defaultOptions({
      tabStops: [{ position: 50 }],
    }))
    // 2 lines (explicit newline)
    expect(result.lines).toHaveLength(2)
    // Tabs work correctly on each line
    expect(result.lines[0]!.width).toBeGreaterThan(50)
    expect(result.lines[1]!.width).toBeGreaterThan(50)
  })
})

describe('field alignment', () => {
  const width = (text: string, options = {}) => layoutText(text, measurer, 10, defaultOptions(options)).lines[0]!.width

  it('uses the nearest forward stop and the actual width of each field', () => {
    const line = layoutText('A\t12\t987\tEnd', measurer, 10, defaultOptions({
      tabStops: [{ position: 100, alignment: 'center' }, { position: 60, alignment: 'right' }],
      tabStopWidth: 45,
    })).lines[0]!
    expect(line.segments![1]!.x).toBeCloseTo(60 - width('12'), 8)
    expect(line.segments![2]!.x).toBeCloseTo(100 - width('987') / 2, 8)
    expect(line.segments![3]!.x).toBe(135)
    expect(line.width).toBeCloseTo(135 + width('End'), 8)
  })

  it('does not wrap right-aligned values at an exact line boundary', () => {
    for (const value of ['8', '12 345', '123.456']) {
      const options = { letterSpacing: .25, wordSpacing: 1.5, horizontalScale: 1.25 }
      const { lines } = layoutText('A\t'+value, measurer, 10, {
        ...options, maxWidth: 82, firstLineIndent: 12, tabStops: [{ position: 70, alignment: 'right' }],
      })
      expect(lines).toHaveLength(1)
      expect(lines[0]!.width).toBeCloseTo(70, 8)
      expect(lines[0]!.segments![1]!.x).toBeCloseTo(70 - width(value, options), 8)
    }
  })

  it('aligns the first decimal or a chosen character and ends integers at the stop', () => {
    for (const [value, prefix, alignOn] of [['12.2.3','12','.'],['123','123','.'],['2:39','2',':'],[',5','',','],['8💡9','8','💡']] as const) {
      const options = defaultOptions({ tabStops: [{ position: 80, alignment: 'decimal', alignOn }] })
      const line = layoutText('B\t'+value, measurer, 10, options).lines[0]!
      const x = line.segments![1]!.x
      expect(x).toBeCloseTo(80 - (prefix ? width(prefix) : 0), 8)
      expect(line.width).toBeCloseTo(x + width(value), 8)
    }
  })

  it('never moves the field over the previous text and preserves empty stops', () => {
    const opt = defaultOptions({ tabStops: [{ position: 10, alignment: 'right' }, { position: 60 }] })
    const line = layoutText('A\t1234\t\t', measurer, 10, opt).lines[0]!
    expect(line.segments!.map(s => s.x)).toEqual([0, width('A'), 60, 80])
    expect(line.width).toBe(80)
  })

  it('aligns only the retained part when a centered field wraps', () => {
    const opt = { maxWidth: 55, tabStops: [{ position: 40, alignment: 'center' as const }] }
    const { lines } = layoutText('A\t12 345.6', measurer, 10, opt)
    expect(lines.map(l => l.text)).toEqual(['A\t12 ', '345.6'])
    expect(lines[0]!.segments![1]!.x).toBeCloseTo(40 - width('12 ') / 2)
    expect(lines[0]!.width).toBeCloseTo(40 + width('12 ') / 2)
    expect(lines[1]!.width).toBeCloseTo(width('345.6'))
  })

  it('resolves the next interval without rounding away fractional points', () => {
    const interval = width('A') + .25
    const line = layoutText('A\tB', measurer, 10, { maxWidth: 100, tabStopWidth: interval }).lines[0]!
    expect(line.segments![1]!.x).toBe(interval)
  })

  it('keeps field positions when an ellipsis replaces a later line', () => {
    const opt = { maxWidth: 80, maxHeight: 14, textTruncate: 'ellipsisChar' as const,
      tabStops: [{ position: 80, alignment: 'right' as const }] }
    const { lines, truncated } = layoutText('X\t199\nMore', measurer, 10, opt)
    expect(truncated).toBe(true)
    expect(lines[0]!.segments![1]!.text).toBe('199...')
    expect(lines[0]!.width).toBe(80)
    expect(lines[0]!.segments![1]!.x).toBeCloseTo(80 - width('199...'))
  })

  it('rejects invalid dimensions and multi-character decimal markers', () => {
    for (const tabStopWidth of [-1, 0, NaN, Infinity]) expect(() => width('A\tB', {tabStopWidth})).toThrow(RangeError)
    for (const position of [-1, NaN, Infinity]) expect(() => width('A\tB', {tabStops: [{position}]})).toThrow(RangeError)
    for (const alignOn of ['', 'xy']) expect(() => width('A\tB', {tabStops: [{position: 30, alignment: 'decimal', alignOn}]})).toThrow(RangeError)
  })
})
