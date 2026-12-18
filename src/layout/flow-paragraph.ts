import type { StaticTextDef, TextFieldDef } from '../types/template.js'
import type { RenderText } from '../types/render.js'
import type { TextContentStyle, FontMap } from './engine.js'
import { canBreakAt, isLineBreakJustificationGap } from './line-break.js'
import { buildGraphemeBoundaryFlags } from './grapheme-break.js'
import { parseMarkup, type StyledRun } from './markup-parser.js'
import { computeLineHeight, layoutText, measureLineAdvances } from './text-layout.js'
import { normalizeUnicodeText } from './unicode-normalization.js'

export interface FlowLine {
  height: number
  nodes: RenderText[]
}

type TextElement = StaticTextDef | TextFieldDef

// Minimize the sum of squared unused widths over legal Unicode break points.
// Equal costs prefer a longer first line. The last line participates in balancing.
function balancedEnds(chars: string[], widths: number[], width: number, indent: number): number[] {
  const n = chars.length
  const boundaries = buildGraphemeBoundaryFlags(chars)
  const legal = [0]
  for (let i = 1; i < n; i++) {
    if (boundaries[i] && canBreakAt(chars, i)) legal.push(i)
  }
  legal.push(n)
  const cost = new Float64Array(legal.length)
  const next = new Uint32Array(legal.length)
  for (let i = legal.length - 2; i >= 0; i--) {
    const start = legal[i]!
    const available = width - (i === 0 ? indent : 0)
    cost[i] = Infinity
    for (let j = i + 1; j < legal.length; j++) {
      const slack = available - (widths[legal[j]!]! - widths[start]!)
      if (slack < -1e-7) break
      const candidate = slack * slack + cost[j]!
      if (candidate <= cost[i]!) {
        cost[i] = candidate
        next[i] = j
      }
    }
  }
  if (!Number.isFinite(cost[0])) throw new Error('Paragraph has no legal line break within the available width')
  const ends: number[] = []
  for (let i = 0; i < legal.length - 1; ) {
    i = next[i]!
    ends.push(legal[i]!)
  }
  return ends
}

export function composeParagraphs(
  text: string,
  elem: TextElement,
  style: TextContentStyle,
  fonts: FontMap,
): FlowLine[][] {
  const runs: StyledRun[] = elem.markup && elem.markup !== 'none' ? parseMarkup(text) : [{ text }]
  const paragraphs: StyledRun[][] = [[]]
  for (const run of runs) {
    const parts = run.text.split(/\r\n|[\r\n\u0085\u2028\u2029]/u)
    for (let i = 0; i < parts.length; i++) {
      if (i) paragraphs.push([])
      if (parts[i])
        paragraphs[paragraphs.length - 1]!.push({ ...run, text: normalizeUnicodeText(parts[i]!, 'NFC') })
    }
  }
  const result: FlowLine[][] = []
  for (const paragraph of paragraphs) result.push(composeLines(paragraph, elem, style, fonts))
  return result
}

function composeLines(runs: StyledRun[], elem: TextElement, style: TextContentStyle, fonts: FontMap): FlowLine[] {
  const pad = elem.padding ?? style.padding
  const left = (pad?.left ?? 0) + (elem.leftIndent ?? 0)
  const width = elem.width - left - (pad?.right ?? 0) - (elem.rightIndent ?? 0)
  const indent = elem.firstLineIndent ?? 0
  const chars: string[] = []
  const widths = [0]
  const spans = []
  const options = {
    maxWidth: Infinity,
    direction: elem.direction ?? style.direction,
    letterSpacing: elem.letterSpacing,
    wordSpacing: elem.wordSpacing,
    horizontalScale: elem.horizontalScale,
    tracking: elem.tracking,
    openTypeScript: elem.openTypeScript ?? style.openTypeScript,
    openTypeLanguage: elem.openTypeLanguage ?? style.openTypeLanguage,
    openTypeFeatures: elem.openTypeFeatures ?? style.openTypeFeatures,
  }
  if (!runs.length) runs.push({ text: '' })
  for (const run of runs) {
    const fontId = run.fontFamily ?? style.fontFamily
    const measurer = fonts.get(fontId)
    if (!measurer) throw new Error('Missing paragraph font: ' + fontId)
    const size = run.fontSize ?? style.fontSize
    if (run.superscript || run.subscript || run.text.includes('\t')) {
      throw new Error('Flow paragraphs require inline text without superscripts, subscripts or tabs')
    }
    const start = chars.length
    const advances = measureLineAdvances(run.text, measurer, size, options)
    let index = 0
    for (const ch of run.text) {
      chars.push(ch)
      widths.push(widths[widths.length - 1]! + advances[index++]!)
    }
    spans.push({ start, end: chars.length, run, fontId, size, measurer })
  }

  const ends = balancedEnds(chars, widths, width, indent)
  const lines: FlowLine[] = []
  let start = 0
  let spanIndex = 0
  for (const end of ends) {
    const inset = start === 0 ? indent : 0
    const nodes: RenderText[] = []
    let ascent = 0,
      descent = 0,
      height = 0,
      advance = 0
    while (spanIndex < spans.length) {
      const span = spans[spanIndex]!
      const { size, measurer, run } = span
      const value = chars.slice(Math.max(start, span.start), Math.min(end, span.end)).join('')
      const baseline = measurer.getAscent(size)
      ascent = Math.max(ascent, baseline)
      descent = Math.max(descent, -measurer.getDescent(size))
      height = Math.max(height, computeLineHeight(measurer, size, elem.lineSpacing))
      if (value) {
        const line = layoutText(value, measurer, size, options).lines[0]!
        nodes.push({
          type: 'text',
          x: advance,
          y: -baseline,
          text: line.text,
          glyphRun: line.run,
          direction: line.direction,
          fontId: span.fontId,
          fontSize: size,
          width: line.width,
          color: run.color ?? style.forecolor,
          bold: run.bold ?? style.bold,
          italic: run.italic ?? style.italic,
          underline: run.underline ?? style.underline,
          strikethrough: run.strikethrough ?? style.strikethrough,
          outlineText: elem.outlineText ?? style.outlineText,
          pdfFontMode: elem.pdfFontMode ?? style.pdfFontMode,
          horizontalScale: elem.horizontalScale,
        })
        advance += line.width
      }
      if (span.end <= end) spanIndex++
      if (span.end >= end) break
    }
    const slack = width - inset - advance
    if (slack < -1e-7) throw new Error('Shaped paragraph line exceeds the available width')
    const align = elem.hAlign ?? style.hAlign
    let x = elem.x + left + inset + (align === 'right' ? slack : align === 'center' ? slack / 2 : 0)
    if (align === 'justify' && end < chars.length && slack > 0) {
      justify(nodes, chars, start, end, slack)
    }
    for (const node of nodes) {
      node.x = x
      node.y += ascent
      x += node.width!
    }
    lines.push({ nodes, height: Math.max(height, ascent + descent) })
    start = end
  }
  return lines
}

function justify(nodes: RenderText[], chars: string[], start: number, end: number, slack: number): void {
  const gaps: { node: RenderText; glyph: number }[] = []
  let pos = start
  for (const node of nodes) {
    const run = node.glyphRun!
    for (let g = 0; g < run.clusters.length; g++) {
      const count = run.clusters[g]!
      pos += count
      if (count && pos < end && isLineBreakJustificationGap(chars, pos - 1)) {
        gaps.push({ node, glyph: g })
      }
    }
  }
  for (const gap of gaps) {
    const delta = slack / gaps.length
    const advances = gap.node.glyphRun!.advances
    advances[gap.glyph] = advances[gap.glyph]! + delta
    gap.node.width = gap.node.width! + delta
  }
}
