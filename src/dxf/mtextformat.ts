/**
 * DXF TEXT special character codes (%%c, %%d, %%p, %%u, %%o, %%k, %%%)
 * and MTEXT inline formatting parser (\P, \~ , \{, \}, \\, \C, \c, \F, \f, \H, \W, \Q, \T, \A, \L, \O, \K, \S, {...}).
 */

import { decodeDxfText } from './strings.js'

export interface DxfTextRunStyle {
  fontFamily?: string
  bold?: boolean
  italic?: boolean
  heightFactor: number
  absoluteHeight?: number
  widthFactor: number
  oblique: number
  tracking: number
  aciColor?: number
  trueColor?: number
  underline: boolean
  overline: boolean
  strikethrough: boolean
  verticalAlign: 0 | 1 | 2
}

export interface DxfFormattedSpan {
  text: string
  style: DxfTextRunStyle
  stacked?: {
    top: string
    bottom: string
    divider: '/' | '#' | '^'
  }
}

export interface DxfMTextParagraph {
  align?: 'left' | 'center' | 'right' | 'justify' | 'distribute'
  firstIndent?: number
  leftIndent?: number
  rightIndent?: number
  spans: DxfFormattedSpan[]
}

const DEFAULT_RUN_STYLE: DxfTextRunStyle = {
  heightFactor: 1,
  widthFactor: 1,
  oblique: 0,
  tracking: 0,
  underline: false,
  overline: false,
  strikethrough: false,
  verticalAlign: 0,
}

function cloneStyle(s: DxfTextRunStyle): DxfTextRunStyle {
  return { ...s }
}

function stylesEqual(a: DxfTextRunStyle, b: DxfTextRunStyle): boolean {
  return a.fontFamily === b.fontFamily
    && a.bold === b.bold
    && a.italic === b.italic
    && a.heightFactor === b.heightFactor
    && a.absoluteHeight === b.absoluteHeight
    && a.widthFactor === b.widthFactor
    && a.oblique === b.oblique
    && a.tracking === b.tracking
    && a.aciColor === b.aciColor
    && a.trueColor === b.trueColor
    && a.underline === b.underline
    && a.overline === b.overline
    && a.strikethrough === b.strikethrough
    && a.verticalAlign === b.verticalAlign
}

/** Expand \U+XXXX, \M+nXXXX, %%c (Ø), %%d (°), %%p (±), %%% (%), and %%nnn character escapes in DXF text. */
export function decodeDxfSpecialChars(input: string): string {
  const unescaped = (input.includes('\\U+') || input.includes('\\u+') || input.includes('\\M+') || input.includes('\\m+'))
    ? decodeDxfText(input.replace(/\\u\+([0-9A-Fa-f]{4})/g, '\\U+$1').replace(/\\m\+([1-5][0-9A-Fa-f]{4})/g, '\\M+$1'))
    : input
  if (!unescaped.includes('%%')) return unescaped
  let out = ''
  let i = 0
  while (i < unescaped.length) {
    if (unescaped.charCodeAt(i) === 37 && unescaped.charCodeAt(i + 1) === 37 && i + 2 < unescaped.length) {
      const ch = unescaped[i + 2]!
      const lower = ch.toLowerCase()
      if (lower === 'c') { out += 'Ø'; i += 3; continue }
      if (lower === 'd') { out += '°'; i += 3; continue }
      if (lower === 'p') { out += '±'; i += 3; continue }
      if (ch === '%') { out += '%'; i += 3; continue }
      if (lower === 'u' || lower === 'o' || lower === 'k') { i += 3; continue }
      if (ch >= '0' && ch <= '9') {
        let end = i + 2
        while (end < unescaped.length && end < i + 5 && unescaped[end]! >= '0' && unescaped[end]! <= '9') end++
        const code = parseInt(unescaped.slice(i + 2, end), 10)
        if (code > 0 && code <= 0x10ffff) out += String.fromCodePoint(code)
        i = end
        continue
      }
    }
    out += unescaped[i]!
    i++
  }
  return out
}

/** Parse single-line DXF TEXT (with %%c, %%d, %%p, %%u, %%o, %%k toggles) into styled spans. */
export function parseDxfSingleText(input: string, initial?: Partial<DxfTextRunStyle>): DxfFormattedSpan[] {
  const style: DxfTextRunStyle = { ...DEFAULT_RUN_STYLE, ...initial }
  const spans: DxfFormattedSpan[] = []
  let buf = ''
  const flush = (): void => {
    if (!buf) return
    const prev = spans[spans.length - 1]
    if (prev && !prev.stacked && stylesEqual(prev.style, style)) {
      prev.text += buf
    } else {
      spans.push({ text: buf, style: cloneStyle(style) })
    }
    buf = ''
  }

  let i = 0
  while (i < input.length) {
    if (input.charCodeAt(i) === 37 && input.charCodeAt(i + 1) === 37 && i + 2 < input.length) {
      const ch = input[i + 2]!
      const lower = ch.toLowerCase()
      if (lower === 'c') { buf += 'Ø'; i += 3; continue }
      if (lower === 'd') { buf += '°'; i += 3; continue }
      if (lower === 'p') { buf += '±'; i += 3; continue }
      if (ch === '%') { buf += '%'; i += 3; continue }
      if (lower === 'u') { flush(); style.underline = !style.underline; i += 3; continue }
      if (lower === 'o') { flush(); style.overline = !style.overline; i += 3; continue }
      if (lower === 'k') { flush(); style.strikethrough = !style.strikethrough; i += 3; continue }
      if (ch >= '0' && ch <= '9') {
        let end = i + 2
        while (end < input.length && end < i + 5 && input[end]! >= '0' && input[end]! <= '9') end++
        const code = parseInt(input.slice(i + 2, end), 10)
        if (code > 0 && code <= 0x10ffff) buf += String.fromCodePoint(code)
        i = end
        continue
      }
    }
    buf += input[i]!
    i++
  }
  flush()
  return spans
}

// AutoCAD MTEXT \c stores a 24-bit integer with Red in low bits and Blue in high bits (0xBBGGRR).
function bgrToRgb24(bgr: number): number {
  const u = bgr & 0xffffff
  const r = u & 0xff
  const g = (u >> 8) & 0xff
  const b = (u >> 16) & 0xff
  return (r << 16) | (g << 8) | b
}

function parseStackPayload(payload: string): { top: string; bottom: string; divider: '/' | '#' | '^' } {
  for (let i = 0; i < payload.length; i++) {
    const ch = payload[i]!
    if (ch === '/' || ch === '#' || ch === '^') {
      return {
        top: decodeDxfSpecialChars(payload.slice(0, i)),
        bottom: decodeDxfSpecialChars(payload.slice(i + 1)),
        divider: ch,
      }
    }
  }
  return { top: decodeDxfSpecialChars(payload), bottom: '', divider: '^' }
}

/** Parse DXF MTEXT inline formatting codes and brace scopes into paragraphs and styled spans. */
export function parseDxfMText(input: string, initial?: Partial<DxfTextRunStyle>): DxfMTextParagraph[] {
  const paragraphs: DxfMTextParagraph[] = [{ spans: [] }]
  let style: DxfTextRunStyle = { ...DEFAULT_RUN_STYLE, ...initial }
  const stack: DxfTextRunStyle[] = []
  let buf = ''

  const currentParagraph = (): DxfMTextParagraph => paragraphs[paragraphs.length - 1]!

  const flush = (): void => {
    if (!buf) return
    const expanded = decodeDxfSpecialChars(buf)
    buf = ''
    if (!expanded) return
    const para = currentParagraph()
    const prev = para.spans[para.spans.length - 1]
    if (prev && !prev.stacked && stylesEqual(prev.style, style)) {
      prev.text += expanded
    } else {
      para.spans.push({ text: expanded, style: cloneStyle(style) })
    }
  }

  let i = 0
  while (i < input.length) {
    const ch = input[i]!
    if (ch === '{') {
      flush()
      stack.push(cloneStyle(style))
      i++
      continue
    }
    if (ch === '}') {
      flush()
      if (stack.length > 0) style = stack.pop()!
      i++
      continue
    }
    if (ch === '\n') {
      flush()
      if (input[i - 1] !== '\r') paragraphs.push({ spans: [] })
      i++
      continue
    }
    if (ch === '\r') {
      flush()
      paragraphs.push({ spans: [] })
      i++
      continue
    }
    if (ch !== '\\' || i + 1 >= input.length) {
      buf += ch
      i++
      continue
    }

    const cmd = input[i + 1]!
    switch (cmd) {
      case '\\':
      case '{':
      case '}':
        buf += cmd
        i += 2
        break
      case '~':
        buf += '\u00a0'
        i += 2
        break
      case 'P':
        flush()
        paragraphs.push({ spans: [] })
        i += 2
        break
      case 'N':
        // Column break treated as paragraph break in flow parsing.
        flush()
        paragraphs.push({ spans: [] })
        i += 2
        break
      case 'L':
        flush()
        style.underline = true
        i += 2
        break
      case 'l':
        flush()
        style.underline = false
        i += 2
        break
      case 'O':
        flush()
        style.overline = true
        i += 2
        break
      case 'o':
        flush()
        style.overline = false
        i += 2
        break
      case 'K':
        flush()
        style.strikethrough = true
        i += 2
        break
      case 'k':
        flush()
        style.strikethrough = false
        i += 2
        break
      case 'C':
      case 'c':
      case 'F':
      case 'f':
      case 'H':
      case 'W':
      case 'Q':
      case 'T':
      case 'A':
      case 'S':
      case 'p': {
        const semi = input.indexOf(';', i + 2)
        const end = semi >= 0 ? semi : input.length
        const arg = input.slice(i + 2, end)
        flush()
        if (cmd === 'C') {
          const aci = parseInt(arg, 10)
          if (Number.isFinite(aci)) {
            style.aciColor = aci
            style.trueColor = undefined
          }
        } else if (cmd === 'c') {
          const bgr = parseInt(arg, 10)
          if (Number.isFinite(bgr)) {
            style.trueColor = bgrToRgb24(bgr)
          }
        } else if (cmd === 'F') {
          if (arg) style.fontFamily = arg
        } else if (cmd === 'f') {
          const parts = arg.split('|')
          if (parts[0]) style.fontFamily = parts[0]
          for (let p = 1; p < parts.length; p++) {
            const opt = parts[p]!
            if (opt === 'b1') style.bold = true
            else if (opt === 'b0') style.bold = false
            else if (opt === 'i1') style.italic = true
            else if (opt === 'i0') style.italic = false
          }
        } else if (cmd === 'H') {
          const rel = arg.endsWith('x') || arg.endsWith('X')
          const val = parseFloat(rel ? arg.slice(0, -1) : arg)
          if (Number.isFinite(val) && val > 0) {
            if (rel) {
              if (style.absoluteHeight !== undefined) style.absoluteHeight *= val
              else style.heightFactor *= val
            } else {
              style.absoluteHeight = val
              style.heightFactor = 1
            }
          }
        } else if (cmd === 'W') {
          const rel = arg.endsWith('x') || arg.endsWith('X')
          const val = parseFloat(rel ? arg.slice(0, -1) : arg)
          if (Number.isFinite(val) && val > 0) {
            style.widthFactor = rel ? style.widthFactor * val : val
          }
        } else if (cmd === 'Q') {
          const val = parseFloat(arg)
          if (Number.isFinite(val)) style.oblique = val
        } else if (cmd === 'T') {
          const val = parseFloat(arg)
          if (Number.isFinite(val)) style.tracking = val
        } else if (cmd === 'A') {
          const val = parseInt(arg, 10)
          if (val === 0 || val === 1 || val === 2) style.verticalAlign = val
        } else if (cmd === 'S') {
          const stacked = parseStackPayload(arg)
          const display = stacked.divider === '^'
            ? (stacked.bottom ? `${stacked.top}/${stacked.bottom}` : stacked.top)
            : `${stacked.top}${stacked.divider}${stacked.bottom}`
          currentParagraph().spans.push({
            text: display,
            style: cloneStyle(style),
            stacked,
          })
        } else if (cmd === 'p') {
          const para = currentParagraph()
          const alignMatch = /q([lcrjd])/i.exec(arg)
          if (alignMatch) {
            const code = alignMatch[1]!.toLowerCase()
            para.align = code === 'c' ? 'center' : code === 'r' ? 'right' : code === 'j' ? 'justify' : code === 'd' ? 'distribute' : 'left'
          }
          const fi = /i([+-]?\d*(?:\.\d+)?)/.exec(arg)
          if (fi) para.firstIndent = parseFloat(fi[1]!)
          const li = /l([+-]?\d*(?:\.\d+)?)/.exec(arg)
          if (li) para.leftIndent = parseFloat(li[1]!)
          const ri = /r([+-]?\d*(?:\.\d+)?)/.exec(arg)
          if (ri) para.rightIndent = parseFloat(ri[1]!)
        }
        i = semi >= 0 ? semi + 1 : input.length
        break
      }
      default:
        buf += ch
        i++
        break
    }
  }
  flush()
  return paragraphs
}

/** Extract plain readable text from DXF TEXT or MTEXT by stripping formatting codes. */
export function dxfPlainText(input: string, multiline = true): string {
  if (!multiline) {
    return parseDxfSingleText(input).map(s => s.text).join('')
  }
  return parseDxfMText(input)
    .map(p => p.spans.map(s => s.text).join(''))
    .join('\n')
}
