import { describe, it, expect } from 'vitest'
import {
  readDxf, writeDxf, writeDxfText, dxfVersion, dxfRecords, dxfValueType, dxfSections,
  dxfBinaryGroups, readEarlyDxf, writeEarlyDxf, type DxfGroup, type DxfDocument,
} from '../../src/index.js'

const utf = (s: string) => new TextEncoder().encode(s)
const signature = 'AutoCAD Binary DXF\r\n\x1a\0'
const latin = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0))
const header = '0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\n'
const body = '0\nENDSEC\n0\nSECTION\n2\nENTITIES\n0\nPOINT\n'
const tail = '0\nENDSEC\n0\nEOF\n'
const file = (value: string) => header + 'AC1032\n' + body + value + tail

describe('Independent reference bytes', () => {
  it('decodes and writes a complete little-endian fixture from a nonzero offset', () => {
    const payload = '\0\0SECTION\0\x02\0ENTITIES\0\0\0POINT\0' +
      '\x0a\0\0\0\0\0\0\0\xf0\x3f' +
      '\x14\0\0\0\0\0\0\0\x04\xc0' +
      '\x46\0\xfe\xff\x5a\0\xff\xff\xff\xff' +
      '\xa0\0\x01\0\0\0\0\0\x20\0' +
      '\x18\x01\x02\0\x22\x01\x01\x36\x01\x03\0\xff\x80' +
      '\0\0ENDSEC\0\0\0EOF\0'
    const source = latin(signature + payload)
    const view = Uint8Array.from([5, 6, ...source, 7]).subarray(2, -1)
    const doc = readDxf(view)
    const expected: DxfGroup[] = [
      { code: 0, value: 'SECTION' }, { code: 2, value: 'ENTITIES' }, { code: 0, value: 'POINT' },
      { code: 10, value: 1 }, { code: 20, value: -2.5 }, { code: 70, value: -2 }, { code: 90, value: -1 },
      { code: 160, value: 9007199254740993n }, { code: 280, value: 2 }, { code: 290, value: true },
      { code: 310, value: Uint8Array.of(0, 255, 128) }, { code: 0, value: 'ENDSEC' }, { code: 0, value: 'EOF' }]
    expect(doc.groups).toEqual(expected)
    expect(writeDxf({ format: 'binary', groups: expected })).toEqual(source)
    for (let end = 0; end < view.length; end++)expect(() => readDxf(view.subarray(0, end))).toThrow()
  })
  it('uses one-byte legacy codes and a 255 escape for XDATA', () => {
    const b = latin(signature + '\0SECTION\0\x02HEADER\0\x09$ACADVER\0\x01AC1009\0\0ENDSEC\0' +
      '\0SECTION\0\x02ENTITIES\0\0POINT\0\xff\xe9\x03APP\0\xff\x2f\x04\x3f\x42\x0f\0\0ENDSEC\0\0EOF\0')
    const d = readDxf(b.buffer)
    expect(dxfVersion(d)).toBe('AC1009')
    expect(d.binaryCodeWidth).toBe(1)
    expect(dxfRecords(d)[0]!.groups.slice(1)).toEqual([{ code: 1001, value: 'APP' }, { code: 1071, value: 999999 }])
    expect(writeDxf(readDxf(writeDxfText(d)), { format: 'binary' })).toEqual(b)
  })
  it('reads CR, LF, CRLF and optional UTF-8 BOM with empty values and literal spaces', () => {
    for (const eol of ['\n', '\r', '\r\n'] as const) {
      const s = file('1\n  a  \n2\n\n3\n日本語\n').replaceAll('\n', eol)
      const d = readDxf(utf('\ufeff' + s))
      expect(dxfRecords(d)[0]!.groups.map(g => g.value)).toEqual(['POINT', '  a  ', '', '日本語'])
      const output = writeDxfText(d, { lineEnding: eol })
      expect(output).toContain('  1' + eol + '  a  ' + eol + '  2' + eol + eol)
    }
  })
  it('distinguishes binary LF from ASCII caret notation, protects literal carets and code sequences', () => {
    const d = readDxf(file('1\nHi^Jthere^ ^G\n'))
    expect(dxfRecords(d)[0]!.groups[1]!.value).toBe('Hi\nthere^\x07')
    const b = writeDxf(d, { format: 'binary' })
    expect(new TextDecoder().decode(b)).toContain('Hi\nthere^\x07')
    expect(writeDxfText(readDxf(b))).toContain('Hi^Jthere^ ^G')
    const g = dxfRecords(d)[0]!.groups[1]!
    g.value = '\\U+ABCD ^J 👩'
    expect(dxfRecords(readDxf(writeDxf(d)))[0]!.groups[1]!.value).toBe(g.value)
  })
  it('decodes code pages before 2007 and reads UTF-8 even when a modern header declares a legacy page', () => {
    const prefix = (v: string) => header + v + '\n9\n$DWGCODEPAGE\n3\nANSI_932\n' + body + '1\n'
    const d = readDxf(latin(prefix('AC1018') + '\x93\xfa\x96\x7b\\U+8A9E\n' + tail))
    expect(dxfRecords(d)[0]!.groups[1]!.value).toBe('日本語')
    expect(writeDxfText(d)).toContain('\\U+65E5\\U+672C\\U+8A9E')
    expect(readDxf(writeDxf(d)).groups).toEqual(d.groups)
    expect(readDxf(writeDxf(d, { format: 'binary' })).groups).toEqual(d.groups)
    const modern = readDxf(utf(prefix('AC1021') + '日本語\n' + tail))
    expect(dxfRecords(modern)[0]!.groups[1]!.value).toBe('日本語')
    expect(() => readDxf(latin(prefix('AC1024') + '\xff\n' + tail))).toThrow()
    const mif = readDxf(file('1\n\\M+193FA\\U+672C\\U+D83D\\U+DE00\n'))
    expect(dxfRecords(mif)[0]!.groups[1]!.value).toBe('日本😀')
  })
  it('keeps DOS EOF and handles the earlier comma format as a distinct grammar', () => {
    const d = readDxf(header + 'AC2.10\n' + body + tail + '\x1a\r\n')
    expect(writeDxfText(d).endsWith('EOF\r\n\x1a\r\n')).toBe(true)
    expect(() => writeDxf(d, { format: 'binary' })).toThrow()
    const bytes = latin('EXTENTS,1\r\n0,1,0,1\r\nTEXT,1\r\n1,2,3,4\r\nLINE,1\r\n\x1aPAD')
    const doc = readEarlyDxf(bytes)
    expect(doc.records).toHaveLength(2)
    expect(doc.records[1]!.lines).toEqual(['1,2,3,4', 'LINE,1'])
    expect(writeEarlyDxf(doc)).toEqual(bytes)
    doc.records[1]!.lines[1] = 'New text'
    expect(readEarlyDxf(writeEarlyDxf(doc)).records[1]!.lines[1]).toBe('New text')
  })
})
describe('Typed group coverage', () => {
  it('exercises every supported code, including both signed 64-bit bounds', () => {
    const values = { string: 'text', double: -35.125, int16: -32768, int32: -2147483648, int64: -(1n << 63n), boolean: true, binary: Uint8Array.of(0, 254, 255) }
    const groups: DxfGroup[] = []
    for (let code = 1; code <= 5010; code++) {
      const t = dxfValueType(code)
      if (t && code !== 999) groups.push({ code, value: values[t] })
    }
    groups.push({ code: 160, value: (1n << 63n) - 1n }, { code: 290, value: false }, { code: 40, value: Number.MIN_VALUE })
    const doc = readDxf(file(''))
    doc.groups.splice(-2, 0, ...groups)
    for (const format of ['binary', 'ascii'] as const) expect(readDxf(writeDxf(doc, { format })).groups).toEqual(doc.groups)
  })
  it('preserves extension data and requires type information to frame unknown binary values', () => {
    const d = readDxf(file('599\nabc\n'))
    expect(dxfRecords(d)[0]!.groups[1]!.value).toBe('abc')
    expect(() => writeDxf(d, { format: 'binary' })).toThrow(/599/)
    const opts = { groupTypes: { 599: 'string' as const } }
    const b = writeDxf(d, { ...opts, format: 'binary' })
    expect(() => readDxf(b)).toThrow(/599/)
    expect(readDxf(b, opts).groups).toEqual(d.groups)
    const comment = readDxf('999\n retain \n' + file(''))
    expect(writeDxfText(comment)).toContain(' retain ')
    expect(() => writeDxf(comment, { format: 'binary' })).toThrow(/999/)
  })
  it('validates chunks and leaves no alias to an input buffer', () => {
    const src = Uint8Array.from({ length: 256 }, (_, i) => i)
    const parts = dxfBinaryGroups(src, 1004)
    expect(parts.map(p => (p.value as Uint8Array).length)).toEqual([127, 127, 2])
    src.fill(0)
    expect(parts[2]!.value).toEqual(Uint8Array.of(254, 255))
  })
  it.each(['70\n32768', '90\n4294967296', '160\n9223372036854775808', '290\n2', '310\nabc', '310\nZ0',
    '310\n' + '01'.repeat(128), '10\nNaN', '10\nInfinity', '10\n1e999', '10\n1a', '90\n2.5', '10\n', '-1\n0'])('rejects invalid data %s', v => {
      expect(() => readDxf(file(v + '\n'))).toThrow()
    })
  it('rejects malformed section nesting and structurally invalid output', () => {
    for (const s of ['', '0\nSECTION\n0\nEOF', '0\nSECTION\n2\nA\n0\nEOF', file('0\nSECTION\n'), '0\nENDSEC\n0\nEOF', '0\nEOF\n0\nEOF', '0\nEOF\n10']) expect(() => readDxf(s)).toThrow()
    const doc: DxfDocument = { format: 'ascii', groups: [{ code: 0, value: 'SECTION' }] }
    expect(() => dxfSections(doc)).toThrow()
    expect(() => writeDxf(doc)).toThrow()
  })
})
