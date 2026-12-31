import { TabLine } from './tab-stops.js'
import type { BandDef, StaticTextDef, TextFieldDef } from '../types/template.js'
import type { RenderText } from '../types/render.js'
import type { TextContentStyle, FontMap } from './engine.js'
import type { FlowLine } from './flow-paragraph.js'
import { graphemeClusters } from './grapheme-break.js'
import { canBreakAt } from './line-break.js'
import { currentStyle, decodeEntities, parseMarkup, type StyledRun } from './markup-parser.js'
import { computeLineHeight, layoutText } from './text-layout.js'

type Element = StaticTextDef | TextFieldDef
type Paragraph = NonNullable<BandDef['paragraph']>
interface Atom {
  source: string
  nodes: RenderText[]
  advance: number
  before: number
  after: number
  gap: number
}

interface Run extends StyledRun {
  ruby?: string
  combine?: boolean
  note?: boolean
}

function runs(text: string, rich: boolean): Run[] {
  if (!rich) return [{ text }]
  const result: Run[] = []
  const stack: Partial<StyledRun>[] = [{}]
  text = text.replace(/<ruby>[\s\S]*?<\/ruby>/giu, ruby => ruby.replace(/<rp>[^<]*<\/rp>/giu, ''))
  let at = 0
  const tags = /<ruby>((?:(?:<rb>)?[^<]+(?:<\/rb>)?<rt>[^<]+<\/rt>)+)<\/ruby>|<(tcy|warichu)>([^<]+)<\/\2>/giu
  for (const m of text.matchAll(tags)) {
    result.push(...parseMarkup(text.slice(at, m.index), stack))
    if (m[1]) {
      // Each explicit base/reading pair remains indivisible at a line break.
      const pairs = /(?:<rb>)?([^<]+)(?:<\/rb>)?<rt>([^<]+)<\/rt>/giu
      for (const pair of m[1].matchAll(pairs)) result.push({ ...currentStyle(stack), text: decodeEntities(pair[1]!), ruby: decodeEntities(pair[2]!) })
    } else {
      result.push({ ...currentStyle(stack), text: decodeEntities(m[3]!), combine: m[2]!.toLowerCase() === 'tcy', note: m[2]!.toLowerCase() === 'warichu' })
    }
    at = m.index! + m[0].length
  }
  result.push(...parseMarkup(text.slice(at), stack))
  return result
}

function lengthOf(node: RenderText): number {
  let sum = 0
  for (const x of node.glyphRun!.advances) sum += x
  return sum
}

function shift(node: RenderText, along: number, across: number, vertical: boolean): void {
  node.x += vertical ? across : along
  node.y += vertical ? along : across
}

type Figure = NonNullable<Paragraph['float']>

// Intersect every edge with the line strip. A concave contour can cross
// either boundary several times, so both clipped endpoints matter.
function exclusion(figure: Figure, top: number, bottom: number): number {
  const points = figure.contour
  const gap = figure.gap ?? 0
  if (!points) return figure.element.width + gap
  let edge = -Infinity
  let a = points[points.length - 1]!
  for (const b of points) {
    const low = a.y <= b.y ? a : b
    const high = a.y <= b.y ? b : a
    if (low.y < bottom && high.y > top) {
      const slope = high.y === low.y ? 0 : (high.x - low.x) / (high.y - low.y)
      const x1 = low.y >= top ? low.x : low.x + slope * (top - low.y)
      const x2 = high.y <= bottom ? high.x : high.x - slope * (high.y - bottom)
      edge = Math.max(edge, figure.side === 'left' ? Math.max(x1, x2) : figure.element.width - Math.min(x1, x2))
    }
    a = b
  }
  return edge === -Infinity ? 0 : edge + gap
}

class Composer {
  readonly vertical: boolean
  readonly mode: TextContentStyle['writingMode']
  readonly pitch: number
  readonly extent: number
  readonly inset: number
  readonly cache = new Map<string, Atom>()

  constructor(
    readonly elem: Element,
    readonly style: TextContentStyle,
    readonly fonts: FontMap,
    readonly paragraph: Paragraph,
  ) {
    this.mode = style.writingMode
    this.vertical = this.mode === 'vertical-rl' || this.mode === 'vertical-lr'
    const figure = paragraph.float
    if (figure?.contour) {
      const points = figure.contour
      if (points.length < 3 || points.some(p => !(p.x >= 0 && p.x <= figure.element.width &&
        p.y >= 0 && p.y <= figure.element.height && Number.isFinite(p.x) && Number.isFinite(p.y)))) {
        throw new Error('Invalid float contour')
      }
    }
    const font = fonts.get(style.fontFamily)
    if (!font) throw new Error('Missing paragraph font: ' + style.fontFamily)
    const pad = elem.padding ?? style.padding
    this.pitch = computeLineHeight(font, style.fontSize, elem.lineSpacing)
    this.inset = (pad?.left ?? 0) + (elem.leftIndent ?? 0)
    this.extent = elem.width - this.inset - (pad?.right ?? 0) - (elem.rightIndent ?? 0)
    if (this.extent <= 0 || (this.vertical && elem.height <= 0))
      throw new Error('Paragraph dimensions must be positive')
  }

  glyph(value: string, run: Run, size: number, vertical = this.vertical, scale = 1): RenderText {
    const { style, elem } = this
    const fontId = run.fontFamily ?? style.fontFamily
    const measurer = this.fonts.get(fontId)
    if (!measurer) throw new Error('Missing paragraph font: ' + fontId)
    const line = layoutText(value, measurer, size, {
      maxWidth: vertical ? measurer.getLineHeight(size) : Infinity,
      writingMode: vertical ? this.mode : 'horizontal-tb',
      direction: elem.direction ?? style.direction,
      openTypeFeatures: elem.openTypeFeatures ?? style.openTypeFeatures,
      openTypeScript: elem.openTypeScript ?? style.openTypeScript,
      openTypeLanguage: elem.openTypeLanguage ?? style.openTypeLanguage,
      letterSpacing: elem.letterSpacing,
      wordSpacing: elem.wordSpacing,
      tracking: elem.tracking,
      horizontalScale: scale * (elem.horizontalScale ?? 1),
    }).lines[0]!
    return {
      type: 'text',
      text: value,
      x: 0,
      y: 0,
      fontId,
      fontSize: size,
      width: vertical ? size : line.width,
      color: run.color ?? style.forecolor,
      direction: line.direction,
      glyphRun: line.run,
      writingMode: vertical ? this.mode : 'horizontal-tb',
      bold: run.bold ?? style.bold,
      italic: run.italic ?? style.italic,
      underline: run.underline ?? style.underline,
      strikethrough: run.strikethrough ?? style.strikethrough,
      outlineText: elem.outlineText ?? style.outlineText,
      pdfFontMode: elem.pdfFontMode ?? style.pdfFontMode,
      horizontalScale: scale * (elem.horizontalScale ?? 1),
    }
  }

  atom(value: string, run: Run): Atom {
    const size = run.fontSize ?? this.style.fontSize
    const vertical = this.vertical
    const half = size / 2
    if (value === '\t') return { source: value, nodes: [], advance: 0, before: 0, after: size, gap: 0 }
    if (run.note) {
      const parts = graphemeClusters(value)
      let split = Math.ceil(parts.length / 2)
      const chars = [...value]
      let best = Infinity
      for (let i = 1, offset = 0; i < parts.length; i++) {
        offset += [...parts[i - 1]!].length
        if (canBreakAt(chars, offset) && Math.abs(parts.length - 2 * i) < best) {
          best = Math.abs(parts.length - 2 * i)
          split = i
        }
      }
      if (!Number.isFinite(best)) throw new Error('Warichu requires two legal lines')
      const first = this.glyph(parts.slice(0, split).join(''), run, half)
      const second = this.glyph(parts.slice(split).join(''), run, half)
      shift(this.mode === 'vertical-rl' ? first : second, 0, half, vertical)
      return {
        source: value,
        nodes: [first, second],
        advance: Math.max(lengthOf(first), lengthOf(second)),
        before: 0,
        after: size,
        gap: 0,
      }
    }
    if (run.combine) {
      if (!vertical) throw new Error('Tate-chu-yoko requires a vertical paragraph')
      let node = this.glyph(value, run, size, false)
      const width = lengthOf(node)
      if (width > size) node = this.glyph(value, run, size, false, size / width)
      node.x = (size - lengthOf(node)) / 2
      return { source: value, nodes: [node], advance: size, before: 0, after: size, gap: 0 }
    }
    const small = run.superscript || run.subscript
    const body = this.glyph(value, run, small ? size * 0.6 : size)
    const nodes = [body]
    let advance = lengthOf(body)
    let before = 0,
      after = size
    if (small) shift(body, 0, (!!run.superscript === vertical ? 0.4 : 0) * size, vertical)
    if (run.ruby) {
      const ruby = this.glyph(run.ruby, run, half)
      const length = lengthOf(ruby)
      const cell = Math.max(advance, length)
      shift(body, (cell - advance) / 2, 0, vertical)
      if (vertical && this.mode === 'vertical-rl') after += half
      else before += half
      shift(ruby, (cell - length) / 2, before ? -half : size, vertical)
      nodes.push(ruby)
      advance = cell
    }
    return { source: value, nodes, advance, before, after, gap: 0 }
  }

  compose(text: string): FlowLine[][] {
    const { elem, style, paragraph, vertical } = this
    const source: Atom[][] = [[]]
    for (const run of runs(text, !!elem.markup && elem.markup !== 'none')) {
      this.cache.clear()
      const parts = run.ruby || run.combine || run.note ? [run.text] : graphemeClusters(run.text)
      for (const value of parts) {
        if (/^(?:\r\n|[\r\n\u0085\u2028\u2029])$/u.test(value)) {
          source.push([])
          continue
        }
        let atom = this.cache.get(value)
        if (!atom) {
          atom = this.atom(value, run)
          this.cache.set(value, atom)
        }
        const atoms = source[source.length - 1]!
        const prev = atoms[atoms.length - 1]?.source
        const gap = prev && paragraph.japanese ? japaneseGap(prev, value, style.fontSize) : 0
        atoms.push({ ...atom, gap })
      }
    }
    const result: FlowLine[][] = []
    let y = 0
    for (const atoms of source) {
      const lines: FlowLine[] = []
      const chars: string[] = []
      const ends: number[] = []
      for (const atom of atoms) {
        chars.push(...atom.source)
        ends.push(chars.length)
      }
      const tabbed = chars.includes('\t')
      let start = 0
      do {
        const figure = paragraph.float
        const wrap = !vertical && figure && y < figure.element.height
        let reserve = wrap ? exclusion(figure, y, y + this.pitch) : 0
        let above = 0, below = style.fontSize, candidate = reserve
        const indent = start === 0 ? (elem.firstLineIndent ?? 0) : 0
        const lineWidth = (vertical ? elem.height : this.extent) - indent
        const fields = tabbed ? new TabLine(elem.tabStops, elem.tabStopWidth) : undefined
        let width = 0,
          end = start
        for (let i = start; i < atoms.length; i++) {
          const a = atoms[i]!
          const gap = i > start ? a.gap : 0
          if (fields) {
            if (a.source === '\t') fields.tab()
            else fields.add(a.source, a.advance, gap)
            width = fields.width
          } else width += gap + a.advance
          const hang = paragraph.hangingPunctuation && /^[、。]$/u.test(a.source) ? a.advance : 0
          if (wrap && figure.contour) {
            above = Math.max(above, a.before)
            below = Math.max(below, a.after)
            if (above + below > this.pitch) candidate = exclusion(figure, y, y + above + below)
          }
          if (width - hang > lineWidth - candidate + 1e-6) break
          if (i === atoms.length - 1 || canBreakAt(chars, ends[i]!)) {
            end = i + 1
            reserve = candidate
          }
        }
        if (end === start && atoms.length)
          throw new Error('No legal break for the inline content in this paragraph')
        // A field may wrap. Resolve its padding against the retained atoms only.
        let hasTabs = false
        if (fields) {
          const final = new TabLine(elem.tabStops, elem.tabStopWidth)
          let lastTab = -1
          for (let i = start; i < end; i++) {
            const a = atoms[i]!
            if (a.source === '\t') {
              if (lastTab >= 0) atoms[lastTab]!.advance = final.padding
              final.tab()
              lastTab = i
            } else final.add(a.source, a.advance, i > start ? a.gap : 0)
          }
          if (lastTab >= 0) {
            atoms[lastTab]!.advance = final.padding
            hasTabs = true
          }
        }
        const nodes: RenderText[] = []
        let before = 0,
          after = style.fontSize,
          extent = 0
        for (let i = start; i < end; i++) {
          const a = atoms[i]!
          before = Math.max(before, a.before)
          after = Math.max(after, a.after)
          extent += a.advance + (i > start ? a.gap : 0)
        }
        const align = elem.hAlign ?? style.hAlign
        const extra = Math.max(0, lineWidth - reserve - extent)
        let pos = indent + (align === 'center' ? extra / 2 : align === 'right' ? extra : 0)
        if (!vertical) pos += elem.x + this.inset + (wrap && figure.side === 'left' ? reserve : 0)
        const pitch = Math.max(this.pitch, before + after)
        const adjust = !hasTabs && align === 'justify' && end < atoms.length && end - start > 1 ? extra / (end - start - 1) : 0
        for (let i = start; i < end; i++) {
          const a = atoms[i]!
          if (i > start) pos += a.gap + adjust
          for (const original of a.nodes) {
            const node = { ...original }
            shift(node, pos, before + (pitch - before - after) / 2, vertical)
            nodes.push(node)
          }
          pos += a.advance
        }
        lines.push({ nodes, height: pitch })
        y += pitch
        start = end
      } while (start < atoms.length)
      result.push(lines)
    }
    if (!vertical) return result
    const blocks: FlowLine[] = []
    let column = 0
    let block: FlowLine | undefined
    for (const paragraphLines of result)
      for (const line of paragraphLines) {
        if (line.height > this.extent) throw new Error('Vertical column exceeds paragraph width')
        if (!block || column + line.height > this.extent) {
          block = { height: elem.height, nodes: [] }
          blocks.push(block)
          column = 0
        }
        const x = elem.x + this.inset + (this.mode === 'vertical-rl' ? this.extent - column - line.height : column)
        for (const node of line.nodes) {
          node.x += x
          block.nodes.push(node)
        }
        column += line.height
      }
    return blocks.map((block) => [block])
  }
}

// Natural spacing in em between ideographs, opening brackets, closing
// brackets, middle dots, full stops and commas. Subtract the white space
// already present in the full-width punctuation glyphs.
const punctuationGlue = [
  [0, 0.5, 0, 0.25, 0, 0],
  [0, 0, 0, 0.25, 0, 0],
  [0.5, 0.5, 0, 0.25, 0, 0],
  [0.25, 0.25, 0.25, 0.5, 0.25, 0.25],
  [0.5, 0.5, 0, 0.75, 0, 0],
  [0.5, 0.5, 0, 0.75, 0, 0],
]
const leadingSpace = [0, 0.5, 0, 0.25, 0, 0]
const trailingSpace = [0, 0, 0.5, 0.25, 0.5, 0.5]

function punctuationClass(ch: string): number {
  if ('（〔［｛〈《「『【｟〘〖'.includes(ch)) return 1
  if ('）〕］｝〉》」』】｠〙〗'.includes(ch)) return 2
  if ('・：；'.includes(ch)) return 3
  if ('。．'.includes(ch)) return 4
  if ('、，'.includes(ch)) return 5
  return 0
}

const japanese = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u
const western = /[A-Za-z0-9]/u
function japaneseGap(left: string, right: string, em: number): number {
  const a = [...left].pop()!,
    b = [...right][0]!
  if ((japanese.test(a) && western.test(b)) || (western.test(a) && japanese.test(b))) return em / 4
  const i = punctuationClass(a),
    j = punctuationClass(b)
  return em * (punctuationGlue[i]![j]! - trailingSpace[i]! - leadingSpace[j]!)
}

export function composeInline(
  text: string,
  elem: Element,
  style: TextContentStyle,
  fonts: FontMap,
  paragraph: Paragraph,
): FlowLine[][] {
  return new Composer(elem, style, fonts, paragraph).compose(text)
}
