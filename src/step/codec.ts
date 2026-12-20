import { deflate } from '../compression/deflate.js'
import { gzipInflate } from '../compression/inflate.js'
import { decodeStepStringContent, encodeStepString } from './strings.js'
import type {
  StepAnchorItem,
  StepAnchorTag,
  StepDataSection,
  StepDocument,
  StepEntity,
  StepHeaderEntity,
  StepReadOptions,
  StepReferenceItem,
  StepSimpleRecord,
  StepValue,
  StepWriteOptions,
} from './values.js'

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i++) {
    let c = i
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c
  }
  return table
})()

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) {
    crc = CRC32_TABLE[(crc ^ data[i]!) & 0xff]! ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function gzipDeflate(data: Uint8Array): Uint8Array {
  const compressed = deflate(data)
  const out = new Uint8Array(10 + compressed.length + 8)
  out[0] = 0x1f
  out[1] = 0x8b
  out[2] = 0x08 // deflate
  out[9] = 0xff // unknown OS
  out.set(compressed, 10)
  const view = new DataView(out.buffer)
  view.setUint32(10 + compressed.length, crc32(data), true)
  view.setUint32(14 + compressed.length, data.length >>> 0, true)
  return out
}

type Token =
  | { kind: 'punct'; value: ';' | '(' | ')' | ',' | '=' | '$' | '*' | '/' | '{' | '}' | ':' }
  | { kind: 'keyword'; value: string }
  | { kind: 'ref'; id: number }
  | { kind: 'constant'; name: string }
  | { kind: 'url'; uri: string }
  | { kind: 'enum'; value: string }
  | { kind: 'string'; value: string }
  | { kind: 'binary'; bytes: Uint8Array; bitLength: number }
  | { kind: 'integer'; value: number | bigint }
  | { kind: 'real'; value: number }
  | { kind: 'eof' }

function parseBinaryLiteral(raw: string, pos: number): { bytes: Uint8Array; bitLength: number } {
  if (raw.length === 0) throw new SyntaxError('Empty STEP binary literal at offset ' + pos)
  const unusedCode = raw.charCodeAt(0) - 48
  if (unusedCode < 0 || unusedCode > 3) {
    throw new SyntaxError('Invalid STEP binary unused-bit indicator at offset ' + pos)
  }
  const hex = stripNewlines(raw.slice(1))
  if (/[^0-9A-Fa-f]/.test(hex)) {
    throw new SyntaxError('Invalid hex digit in STEP binary literal at offset ' + pos)
  }
  if (hex.length === 0) {
    if (unusedCode !== 0) throw new SyntaxError('Empty STEP binary literal cannot have unused bits at offset ' + pos)
    return { bytes: new Uint8Array(0), bitLength: 0 }
  }
  const bitLength = hex.length * 4 - unusedCode
  if (bitLength <= 0) throw new SyntaxError('Invalid STEP binary bit length at offset ' + pos)
  // Pack nibbles MSB-first into bytes so bitLength and leading bits round-trip losslessly.
  const paddedHex = hex.length % 2 === 1 ? '0' + hex : hex
  const firstMask = (0x0f >>> unusedCode) & 0x0f
  const bytes = new Uint8Array(paddedHex.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    let hi = parseInt(paddedHex[2 * i]!, 16)
    let lo = parseInt(paddedHex[2 * i + 1]!, 16)
    if (i === 0) {
      if (hex.length % 2 === 1) lo &= firstMask
      else hi &= firstMask
    }
    bytes[i] = (hi << 4) | lo
  }
  // If hex had an odd number of nibbles and bitLength <= (bytes.length - 1) * 8, trim leading pad byte.
  // Specifically, for 1 nibble with unusedCode=0..3, bitLength is 1..4 -> 1 byte (`bytes` already length 1).
  // For 3 nibbles with unusedCode=0..3, bitLength is 9..12 -> 2 bytes (`bytes` already length 2).
  return { bytes, bitLength }
}

function formatBinaryLiteral(bytes: Uint8Array, bitLength: number): string {
  if (!Number.isInteger(bitLength) || bitLength < 0) {
    throw new RangeError('Invalid STEP binary bit length: ' + bitLength)
  }
  if (bitLength === 0) return '"0"'
  const minBytes = Math.ceil(bitLength / 8)
  if (bytes.length < minBytes) {
    throw new RangeError('STEP binary byte array shorter than bit length ' + bitLength)
  }
  const nibbles = Math.ceil(bitLength / 4)
  const unused = nibbles * 4 - bitLength
  let hex = ''
  for (let i = 0; i < minBytes; i++) {
    hex += bytes[i]!.toString(16).toUpperCase().padStart(2, '0')
  }
  // Slice the trailing `nibbles` hex digits and mask unused high bits of the leading nibble.
  const sliced = hex.slice(hex.length - nibbles)
  const firstNibble = parseInt(sliced[0]!, 16) & ((0x0f >>> unused) & 0x0f)
  return '"' + String(unused) + firstNibble.toString(16).toUpperCase() + sliced.slice(1) + '"'
}

function stripNewlines(s: string): string {
  return s.indexOf('\n') < 0 && s.indexOf('\r') < 0 ? s : s.replace(/[\r\n]+/g, '')
}

class StepLexer {
  private pos = 0
  private readonly len: number

  constructor(private readonly src: string) {
    this.len = src.length
    if (this.len > 0 && src.charCodeAt(0) === 0xfeff) this.pos = 1
  }

  get offset(): number {
    return this.pos
  }

  private skipSpaceAndComments(): void {
    const s = this.src
    while (this.pos < this.len) {
      const c = s.charCodeAt(this.pos)
      if (c === 32 || c === 9 || c === 10 || c === 13 || c === 11 || c === 12) {
        this.pos++
        continue
      }
      if (c === 47 && s.charCodeAt(this.pos + 1) === 42) {
        const close = s.indexOf('*/', this.pos + 2)
        if (close < 0) throw new SyntaxError('Unterminated STEP comment at offset ' + this.pos)
        this.pos = close + 2
        continue
      }
      break
    }
  }

  readSignatureAfterKeyword(): string {
    this.skipSpaceAndComments()
    if (this.src[this.pos] !== ';') {
      throw new SyntaxError('Expected ";" after STEP SIGNATURE at offset ' + this.pos)
    }
    this.pos++
    this.skipSpaceAndComments()
    const start = this.pos
    const end = this.src.indexOf('ENDSEC;', start)
    if (end < 0) throw new SyntaxError('Unterminated STEP SIGNATURE section at offset ' + start)
    const body = this.src.slice(start, end).trim()
    this.pos = end + 7
    return body
  }

  next(): Token {
    this.skipSpaceAndComments()
    if (this.pos >= this.len) return { kind: 'eof' }
    const s = this.src
    const start = this.pos
    const ch = s[start]!
    const code = ch.charCodeAt(0)

    if (
      ch === ';' ||
      ch === '(' ||
      ch === ')' ||
      ch === ',' ||
      ch === '=' ||
      ch === '$' ||
      ch === '*' ||
      ch === '/' ||
      ch === '{' ||
      ch === '}' ||
      ch === ':'
    ) {
      this.pos++
      return { kind: 'punct', value: ch }
    }

    // String literal '...' (allowing 80-column physical line wrap even between doubled quotes '' -> '\r\n')
    if (ch === "'") {
      let p = start + 1
      while (p < this.len) {
        const c = s.charCodeAt(p)
        if (c === 39) {
          let nextNonBreak = p + 1
          while (nextNonBreak < this.len && (s.charCodeAt(nextNonBreak) === 10 || s.charCodeAt(nextNonBreak) === 13)) {
            nextNonBreak++
          }
          if (s.charCodeAt(nextNonBreak) === 39) {
            p = nextNonBreak + 1
            continue
          }
          const interior = s.slice(start + 1, p)
          this.pos = p + 1
          return { kind: 'string', value: decodeStepStringContent(interior) }
        }
        p++
      }
      throw new SyntaxError('Unterminated STEP string literal at offset ' + start)
    }

    // Binary literal "..."
    if (ch === '"') {
      const close = s.indexOf('"', start + 1)
      if (close < 0) throw new SyntaxError('Unterminated STEP binary literal at offset ' + start)
      const parsed = parseBinaryLiteral(s.slice(start + 1, close), start)
      this.pos = close + 1
      return { kind: 'binary', bytes: parsed.bytes, bitLength: parsed.bitLength }
    }

    // Entity instance reference #123
    if (ch === '#') {
      let p = start + 1
      while (p < this.len) {
        const c = s.charCodeAt(p)
        if (c >= 48 && c <= 57) p++
        else break
      }
      if (p === start + 1) throw new SyntaxError('Expected digits after # at offset ' + start)
      const id = Number(s.slice(start + 1, p))
      if (!Number.isSafeInteger(id)) throw new RangeError('STEP entity id exceeds safe integer at offset ' + start)
      this.pos = p
      return { kind: 'ref', id }
    }

    // Edition 3 constant reference @name
    if (ch === '@') {
      let p = start + 1
      while (p < this.len && /[A-Za-z0-9_]/.test(s[p]!)) p++
      const name = s.slice(start + 1, p)
      if (!/^[A-Za-z0-9_]+$/.test(name)) {
        throw new SyntaxError('Invalid STEP constant reference at offset ' + start)
      }
      this.pos = p
      return { kind: 'constant', name }
    }

    // Edition 3 URI <...>
    if (ch === '<') {
      const close = s.indexOf('>', start + 1)
      if (close < 0) throw new SyntaxError('Unterminated STEP URI at offset ' + start)
      const uri = stripNewlines(s.slice(start + 1, close))
      if (/[<>]/.test(uri)) throw new SyntaxError('Invalid STEP URI at offset ' + start)
      this.pos = close + 1
      return { kind: 'url', uri }
    }

    // Enumeration .NAME. (or leading-dot real like .5 if encountered)
    if (ch === '.') {
      const nextCode = s.charCodeAt(start + 1)
      if (nextCode >= 48 && nextCode <= 57) {
        return this.readNumber()
      }
      let p = start + 1
      while (p < this.len && s.charCodeAt(p) !== 46) {
        const c = s[p]!
        if (!/[A-Za-z0-9_]/.test(c)) {
          throw new SyntaxError('Invalid STEP enumeration token at offset ' + start)
        }
        p++
      }
      if (p >= this.len || p === start + 1) {
        throw new SyntaxError('Unterminated STEP enumeration token at offset ' + start)
      }
      const value = s.slice(start + 1, p).toUpperCase()
      if (!/^[A-Z_][A-Z0-9_]*$/.test(value)) {
        throw new SyntaxError('Invalid STEP enumeration identifier at offset ' + start)
      }
      this.pos = p + 1
      return { kind: 'enum', value }
    }

    // Number (integer or real)
    if ((code >= 48 && code <= 57) || ch === '+' || ch === '-') {
      return this.readNumber()
    }

    // Keyword (standard, hyphenated ISO-10303-21 / END-ISO-10303-21, !USER_DEFINED, &SCOPE)
    if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122) || ch === '_' || ch === '!' || ch === '&') {
      let p = start + 1
      while (p < this.len) {
        const c = s.charCodeAt(p)
        if (
          (c >= 65 && c <= 90) ||
          (c >= 97 && c <= 122) ||
          (c >= 48 && c <= 57) ||
          c === 95 ||
          c === 45
        ) {
          p++
        } else {
          break
        }
      }
      const kw = s.slice(start, p).toUpperCase()
      if ((kw === '!' || kw === '&') || (kw.includes('-') && kw !== 'ISO-10303-21' && kw !== 'END-ISO-10303-21')) {
        throw new SyntaxError('Invalid STEP keyword ' + kw + ' at offset ' + start)
      }
      this.pos = p
      return { kind: 'keyword', value: kw }
    }

    // DOS EOF marker only if nothing but whitespace follows
    if (code === 0x1a) {
      this.pos++
      this.skipSpaceAndComments()
      if (this.pos === this.len) return { kind: 'eof' }
    }

    throw new SyntaxError('Unexpected character ' + JSON.stringify(ch) + ' in STEP at offset ' + start)
  }

  private readNumber(): Token {
    const s = this.src
    const start = this.pos
    let p = start
    if (s[p] === '+' || s[p] === '-') p++
    let intDigits = 0
    while (p < this.len && s.charCodeAt(p) >= 48 && s.charCodeAt(p) <= 57) {
      p++
      intDigits++
    }
    let isReal = false
    if (p < this.len && s[p] === '.') {
      isReal = true
      p++
      let fracDigits = 0
      while (p < this.len && s.charCodeAt(p) >= 48 && s.charCodeAt(p) <= 57) {
        p++
        fracDigits++
      }
      if (intDigits === 0 && fracDigits === 0) {
        throw new SyntaxError('Invalid STEP number at offset ' + start)
      }
    } else if (intDigits === 0) {
      throw new SyntaxError('Invalid STEP sign token at offset ' + start)
    }
    if (p < this.len && (s[p] === 'E' || s[p] === 'e')) {
      isReal = true
      p++
      if (p < this.len && (s[p] === '+' || s[p] === '-')) p++
      const expStart = p
      while (p < this.len && s.charCodeAt(p) >= 48 && s.charCodeAt(p) <= 57) p++
      if (p === expStart) throw new SyntaxError('Invalid STEP exponent at offset ' + start)
    }
    // Reject trailing identifier characters glued directly to a number (e.g. `12abc`).
    if (p < this.len && /[A-Za-z_]/.test(s[p]!)) {
      throw new SyntaxError('Invalid trailing character in STEP number at offset ' + start)
    }
    const raw = s.slice(start, p)
    this.pos = p
    if (isReal) {
      const value = Number(raw)
      if (!Number.isFinite(value)) throw new RangeError('Non-finite STEP real literal at offset ' + start)
      return { kind: 'real', value }
    }
    const asNum = Number(raw)
    if (Number.isSafeInteger(asNum)) {
      return { kind: 'integer', value: Object.is(asNum, -0) ? 0 : asNum }
    }
    return { kind: 'integer', value: BigInt(raw) }
  }
}

class StepParser {
  private lookahead: Token

  constructor(private readonly lexer: StepLexer) {
    this.lookahead = lexer.next()
  }

  private take(): Token {
    const cur = this.lookahead
    this.lookahead = this.lexer.next()
    return cur
  }

  private isKeyword(expected: string): boolean {
    return this.lookahead.kind === 'keyword' && this.lookahead.value === expected
  }

  private isPunct(expected: string): boolean {
    return this.lookahead.kind === 'punct' && this.lookahead.value === expected
  }

  private expectPunct(expected: ';' | '(' | ')' | ',' | '=' | '$' | '*' | '/' | '{' | '}' | ':'): void {
    const tok = this.take()
    if (tok.kind !== 'punct' || tok.value !== expected) {
      throw new SyntaxError('Expected STEP "' + expected + '" but found ' + tok.kind + ' near offset ' + this.lexer.offset)
    }
  }

  private expectKeyword(expected?: string): string {
    const tok = this.take()
    if (tok.kind !== 'keyword' || (expected !== undefined && tok.value !== expected)) {
      throw new SyntaxError(
        'Expected STEP keyword ' + (expected ?? '') + ' but found ' + tok.kind + ' near offset ' + this.lexer.offset,
      )
    }
    return tok.value
  }

  parseDocument(format: 'p21' | 'stpz'): StepDocument {
    this.expectKeyword('ISO-10303-21')
    this.expectPunct(';')

    this.expectKeyword('HEADER')
    this.expectPunct(';')
    const header: StepHeaderEntity[] = []
    while (!this.isKeyword('ENDSEC')) {
      const typeName = this.expectKeyword()
      const parameters = this.parseParameterList()
      this.expectPunct(';')
      header.push({ typeName, parameters })
    }
    this.expectKeyword('ENDSEC')
    this.expectPunct(';')

    let anchors: StepAnchorItem[] | undefined
    if (this.isKeyword('ANCHOR')) {
      this.take()
      this.expectPunct(';')
      anchors = []
      while (!this.isKeyword('ENDSEC')) {
        const uriTok = this.take()
        if (uriTok.kind !== 'url') throw new SyntaxError('Expected <anchor> in STEP ANCHOR section')
        this.expectPunct('=')
        const value = this.parseParameter()
        let tags: StepAnchorTag[] | undefined
        while (this.isPunct('{')) {
          this.expectPunct('{')
          const tagName = this.expectKeyword()
          this.expectPunct(':')
          const tagValue = this.parseParameter()
          this.expectPunct('}')
          tags ??= []
          tags.push({ name: tagName, value: tagValue })
        }
        this.expectPunct(';')
        anchors.push(tags ? { name: uriTok.uri, value, tags } : { name: uriTok.uri, value })
      }
      this.expectKeyword('ENDSEC')
      this.expectPunct(';')
    }

    let references: StepReferenceItem[] | undefined
    if (this.isKeyword('REFERENCE')) {
      this.take()
      this.expectPunct(';')
      references = []
      while (!this.isKeyword('ENDSEC')) {
        const lhsTok = this.take()
        if (lhsTok.kind !== 'ref' && lhsTok.kind !== 'constant') {
          throw new SyntaxError('Expected #id or @name in STEP REFERENCE section')
        }
        this.expectPunct('=')
        const uriTok = this.take()
        if (uriTok.kind !== 'url') throw new SyntaxError('Expected <uri> in STEP REFERENCE section')
        this.expectPunct(';')
        references.push({
          lhs: lhsTok.kind === 'ref' ? { kind: 'ref', id: lhsTok.id } : { kind: 'constant', name: lhsTok.name },
          uri: uriTok.uri,
        })
      }
      this.expectKeyword('ENDSEC')
      this.expectPunct(';')
    }

    const dataSections: StepDataSection[] = []
    while (this.isKeyword('DATA')) {
      this.take()
      let name: string | undefined
      let schema: string | undefined
      if (this.isPunct('(')) {
        const sectionParams = this.parseParameterList()
        if (sectionParams.length !== 2) {
          throw new SyntaxError('Parameterized STEP DATA section requires (name, (schema))')
        }
        const rawName = sectionParams[0]!
        if (rawName.kind === 'string') name = rawName.value
        else if (rawName.kind !== 'unset') throw new SyntaxError('Invalid STEP DATA section name')
        const schemaList = sectionParams[1]!
        if (schemaList.kind !== 'list' || schemaList.items.length < 1 || schemaList.items[0]!.kind !== 'string') {
          throw new SyntaxError('Invalid STEP DATA section schema list')
        }
        schema = schemaList.items[0]!.value
      }
      this.expectPunct(';')
      const entities: StepEntity[] = []
      while (!this.isKeyword('ENDSEC')) {
        entities.push(this.parseEntityInstance())
      }
      this.expectKeyword('ENDSEC')
      this.expectPunct(';')
      const sec: StepDataSection = { entities }
      if (name !== undefined) sec.name = name
      if (schema !== undefined) sec.schema = schema
      dataSections.push(sec)
    }

    if (dataSections.length === 0) {
      throw new SyntaxError('STEP document requires at least one DATA section')
    }

    this.expectKeyword('END-ISO-10303-21')
    this.expectPunct(';')

    let signatures: string[] | undefined
    while (this.isKeyword('SIGNATURE')) {
      const sig = this.lexer.readSignatureAfterKeyword()
      this.lookahead = this.lexer.next()
      signatures ??= []
      signatures.push(sig)
    }

    if ((this.lookahead as Token).kind !== 'eof') {
      throw new SyntaxError('Unexpected trailing tokens after END-ISO-10303-21;')
    }

    const doc: StepDocument = { format, header, dataSections }
    if (anchors !== undefined) doc.anchors = anchors
    if (references !== undefined) doc.references = references
    if (signatures !== undefined) doc.signatures = signatures
    return doc
  }

  private parseEntityInstance(): StepEntity {
    const idTok = this.take()
    if (idTok.kind !== 'ref') {
      throw new SyntaxError('Expected #id at start of STEP entity instance near offset ' + this.lexer.offset)
    }
    this.expectPunct('=')

    let scope: StepEntity[] | undefined
    let exportsList: number[] | undefined
    if (this.isKeyword('&SCOPE')) {
      this.take()
      scope = []
      while (!this.isKeyword('ENDSCOPE')) {
        scope.push(this.parseEntityInstance())
      }
      this.expectKeyword('ENDSCOPE')
      if (this.isPunct('/')) {
        this.take()
        exportsList = []
        while (!this.isPunct('/')) {
          const refTok = this.take()
          if (refTok.kind !== 'ref') throw new SyntaxError('Expected #id in STEP ENDSCOPE export list')
          exportsList.push(refTok.id)
          if (this.isPunct(',')) this.take()
        }
        this.expectPunct('/')
      }
    }

    const records: StepSimpleRecord[] = []
    if (this.isPunct('(')) {
      this.take()
      while (!this.isPunct(')')) {
        const typeName = this.expectKeyword()
        const parameters = this.parseParameterList()
        records.push({ typeName, parameters })
      }
      this.expectPunct(')')
      if (records.length === 0) throw new SyntaxError('Empty complex STEP entity #' + idTok.id)
    } else {
      const typeName = this.expectKeyword()
      const parameters = this.parseParameterList()
      records.push({ typeName, parameters })
    }
    this.expectPunct(';')

    const entity: StepEntity = { id: idTok.id, records }
    if (scope !== undefined) entity.scope = scope
    if (exportsList !== undefined) entity.exports = exportsList
    return entity
  }

  private parseParameterList(): StepValue[] {
    this.expectPunct('(')
    const items: StepValue[] = []
    if (this.lookahead.kind === 'punct' && this.lookahead.value === ')') {
      this.take()
      return items
    }
    while (true) {
      items.push(this.parseParameter())
      if (this.lookahead.kind === 'punct' && this.lookahead.value === ',') {
        this.take()
        continue
      }
      break
    }
    this.expectPunct(')')
    return items
  }

  private parseParameter(): StepValue {
    const tok = this.take()
    switch (tok.kind) {
      case 'punct':
        if (tok.value === '$') return { kind: 'unset' }
        if (tok.value === '*') return { kind: 'derived' }
        if (tok.value === '(') {
          const items: StepValue[] = []
          if (this.lookahead.kind === 'punct' && this.lookahead.value === ')') {
            this.take()
            return { kind: 'list', items }
          }
          while (true) {
            items.push(this.parseParameter())
            if (this.lookahead.kind === 'punct' && this.lookahead.value === ',') {
              this.take()
              continue
            }
            break
          }
          this.expectPunct(')')
          return { kind: 'list', items }
        }
        break
      case 'integer':
        return { kind: 'integer', value: tok.value }
      case 'real':
        return { kind: 'real', value: tok.value }
      case 'string':
        return { kind: 'string', value: tok.value }
      case 'enum':
        return { kind: 'enum', value: tok.value }
      case 'binary':
        return { kind: 'binary', bytes: tok.bytes, bitLength: tok.bitLength }
      case 'ref':
        return { kind: 'ref', id: tok.id }
      case 'constant':
        return { kind: 'constant', name: tok.name }
      case 'url':
        return { kind: 'url', uri: tok.uri }
      case 'keyword': {
        this.expectPunct('(')
        const parameter = this.parseParameter()
        this.expectPunct(')')
        return { kind: 'typed', typeName: tok.value, parameter }
      }
      case 'eof':
        break
    }
    throw new SyntaxError('Unexpected STEP parameter token ' + tok.kind + ' near offset ' + this.lexer.offset)
  }
}

function decodeStepBytes(bytes: Uint8Array, encoding?: string): string {
  const hasBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
  const payload = hasBom ? bytes.subarray(3) : bytes
  const label = encoding ? encoding.toLowerCase() : 'utf-8'
  return new TextDecoder(label, { fatal: true }).decode(payload)
}

/**
 * Parse an ISO 10303-21 clear-text (`.stp` / `.step` / `.p21`) or gzip-compressed (`.stpZ`) exchange file.
 */
export function readStep(input: string | Uint8Array | ArrayBuffer, options: StepReadOptions = {}): StepDocument {
  if (typeof input === 'string') {
    return new StepParser(new StepLexer(input)).parseDocument('p21')
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  if (bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b) {
    const inflated = gzipInflate(bytes)
    return new StepParser(new StepLexer(decodeStepBytes(inflated, options.encoding))).parseDocument('stpz')
  }
  return new StepParser(new StepLexer(decodeStepBytes(bytes, options.encoding))).parseDocument('p21')
}

function formatReal(value: number): string {
  if (!Number.isFinite(value)) throw new RangeError('Non-finite STEP real value: ' + value)
  if (Object.is(value, -0)) return '-0.'
  const s = String(value)
  if (s.includes('e') || s.includes('E')) {
    const [mantissa, exp] = s.split(/[eE]/)
    const m = mantissa!.includes('.') ? mantissa! : mantissa! + '.'
    return m + 'E' + exp!
  }
  return s.includes('.') ? s : s + '.'
}

function formatInteger(value: number | bigint): string {
  if (typeof value === 'bigint') return String(value)
  if (!Number.isInteger(value) || !Number.isSafeInteger(value)) {
    throw new RangeError('Unsafe or non-integer STEP integer value: ' + value)
  }
  return Object.is(value, -0) ? '0' : String(value)
}

function checkKeyword(name: string, label: string): string {
  const upper = name.trim().toUpperCase()
  if (!/^[!]?[A-Z_][A-Z0-9_]*$/.test(upper)) {
    throw new RangeError('Invalid STEP ' + label + ' keyword: ' + name)
  }
  return upper
}

function formatValue(value: StepValue, stringMode: 'ascii' | 'utf8'): string {
  switch (value.kind) {
    case 'unset':
      return '$'
    case 'derived':
      return '*'
    case 'integer':
      return formatInteger(value.value)
    case 'real':
      return formatReal(value.value)
    case 'string':
      return encodeStepString(value.value, stringMode)
    case 'enum': {
      const upper = value.value.trim().toUpperCase()
      if (!/^[A-Z_][A-Z0-9_]*$/.test(upper)) throw new RangeError('Invalid STEP enum value: ' + value.value)
      return '.' + upper + '.'
    }
    case 'binary':
      return formatBinaryLiteral(value.bytes, value.bitLength)
    case 'ref':
      if (!Number.isInteger(value.id) || value.id < 0) throw new RangeError('Invalid STEP entity id: ' + value.id)
      return '#' + String(value.id)
    case 'constant':
      if (!/^[A-Za-z0-9_]+$/.test(value.name)) throw new RangeError('Invalid STEP constant: ' + value.name)
      return '@' + value.name
    case 'url':
      if (/[\r\n<>]/.test(value.uri)) throw new RangeError('Invalid STEP URI: ' + value.uri)
      return '<' + value.uri + '>'
    case 'typed':
      return checkKeyword(value.typeName, 'type') + '(' + formatValue(value.parameter, stringMode) + ')'
    case 'list':
      return '(' + value.items.map(item => formatValue(item, stringMode)).join(',') + ')'
  }
}

function formatRecord(record: StepSimpleRecord, stringMode: 'ascii' | 'utf8'): string {
  const kw = checkKeyword(record.typeName, 'entity')
  return kw + '(' + record.parameters.map(p => formatValue(p, stringMode)).join(',') + ')'
}

function formatEntity(entity: StepEntity, stringMode: 'ascii' | 'utf8', eol: string): string {
  if (!Number.isInteger(entity.id) || entity.id < 0) throw new RangeError('Invalid STEP entity id: ' + entity.id)
  if (entity.records.length === 0) throw new RangeError('STEP entity #' + entity.id + ' has no records')
  let scopePrefix = ''
  if (entity.scope && entity.scope.length > 0) {
    const inner = entity.scope.map(child => formatEntity(child, stringMode, eol)).join(eol)
    const exp =
      entity.exports && entity.exports.length > 0
        ? ' /' + entity.exports.map(id => '#' + id).join(',') + '/'
        : ''
    scopePrefix = '&SCOPE' + eol + inner + eol + 'ENDSCOPE' + exp + ' '
  }
  const body =
    entity.records.length === 1
      ? formatRecord(entity.records[0]!, stringMode)
      : '(' + entity.records.map(r => formatRecord(r, stringMode)).join(' ') + ')'
  return '#' + String(entity.id) + '=' + scopePrefix + body + ';'
}

/**
 * Serialize a `StepDocument` into canonical ISO 10303-21 clear text.
 */
export function writeStepText(doc: StepDocument, options: Omit<StepWriteOptions, 'format'> = {}): string {
  const eol = options.lineEnding ?? '\n'
  if (eol !== '\n' && eol !== '\r\n') throw new RangeError('Invalid STEP line ending')
  const stringMode = options.stringEncoding ?? 'ascii'
  if (stringMode !== 'ascii' && stringMode !== 'utf8') {
    throw new RangeError('Invalid STEP stringEncoding: ' + String(stringMode))
  }
  if (!doc.dataSections || doc.dataSections.length === 0) {
    throw new RangeError('STEP document requires at least one DATA section')
  }

  const lines: string[] = ['ISO-10303-21;', 'HEADER;']
  for (const h of doc.header) {
    lines.push(formatRecord(h, stringMode) + ';')
  }
  lines.push('ENDSEC;')

  if (doc.anchors && doc.anchors.length > 0) {
    lines.push('ANCHOR;')
    for (const a of doc.anchors) {
      if (/[\r\n<>]/.test(a.name)) throw new RangeError('Invalid STEP anchor name: ' + a.name)
      let tagSuffix = ''
      if (a.tags && a.tags.length > 0) {
        for (const t of a.tags) {
          const tName = checkKeyword(t.name, 'anchor tag')
          tagSuffix += ' {' + tName + ':' + formatValue(t.value, stringMode) + '}'
        }
      }
      lines.push('<' + a.name + '>=' + formatValue(a.value, stringMode) + tagSuffix + ';')
    }
    lines.push('ENDSEC;')
  }

  if (doc.references && doc.references.length > 0) {
    lines.push('REFERENCE;')
    for (const r of doc.references) {
      const lhs = r.lhs.kind === 'ref' ? '#' + r.lhs.id : '@' + r.lhs.name
      if (/[\r\n<>]/.test(r.uri)) throw new RangeError('Invalid STEP reference URI: ' + r.uri)
      lines.push(lhs + '=<' + r.uri + '>;')
    }
    lines.push('ENDSEC;')
  }

  for (const sec of doc.dataSections) {
    if (sec.name !== undefined || sec.schema !== undefined) {
      const nameVal: StepValue = sec.name !== undefined ? { kind: 'string', value: sec.name } : { kind: 'unset' }
      const schemaVal: StepValue = { kind: 'list', items: [{ kind: 'string', value: sec.schema ?? '' }] }
      lines.push('DATA(' + formatValue(nameVal, stringMode) + ',' + formatValue(schemaVal, stringMode) + ');')
    } else {
      lines.push('DATA;')
    }
    for (const entity of sec.entities) {
      lines.push(formatEntity(entity, stringMode, eol))
    }
    lines.push('ENDSEC;')
  }

  lines.push('END-ISO-10303-21;')

  if (doc.signatures && doc.signatures.length > 0) {
    for (const sig of doc.signatures) {
      lines.push('SIGNATURE;', sig, 'ENDSEC;')
    }
  }

  return lines.join(eol) + eol
}

/**
 * Serialize a `StepDocument` to UTF-8 bytes (`format: 'p21'`) or RFC 1952 gzip-compressed `.stpZ` bytes (`format: 'stpz'`).
 */
export function writeStep(doc: StepDocument, options: StepWriteOptions = {}): Uint8Array {
  const format = options.format ?? doc.format
  if (format !== 'p21' && format !== 'stpz') {
    throw new RangeError('Invalid STEP format: ' + String(format))
  }
  const utf8 = new TextEncoder().encode(writeStepText(doc, options))
  return format === 'stpz' ? gzipDeflate(utf8) : utf8
}
