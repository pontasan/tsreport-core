import { describe, expect, it } from 'vitest'
import { identityPdfCMap, parsePdfCMap } from '../../src/pdf/pdf-cmap.js'

const encode = (value: string): Uint8Array => new TextEncoder().encode(value)

describe('PDF CMap execution', () => {
  it('executes 1-to-4-byte code spaces, CID mappings, notdef mappings, Unicode mappings, and WMode', () => {
    const cmap = parsePdfCMap(encode(`
      /WMode 1 def
      4 begincodespacerange
      <00> <7F>
      <8100> <81FF>
      <820000> <82FFFF>
      <83000000> <83FFFFFF>
      endcodespacerange
      1 begincidchar <41> 5 endcidchar
      1 begincidrange <8100> <8101> 10 endcidrange
      1 beginnotdefchar <820001> 99 endnotdefchar
      1 beginnotdefrange <83000000> <830000FF> 77 endnotdefrange
      2 beginbfchar <41> <0041> <820001> <03A9> endbfchar
      2 beginbfrange
      <8100> <8101> <0061>
      <83000000> <83000001> [<0063> <0064>]
      endbfrange
    `))

    const bytes = new Uint8Array([0x41, 0x81, 0x00, 0x81, 0x01, 0x82, 0x00, 0x01, 0x83, 0, 0, 1])
    const codes = cmap.decode(bytes)
    expect(codes.map(code => code.length)).toEqual([1, 2, 2, 3, 4])
    expect(codes.map(code => cmap.cid(code))).toEqual([5, 10, 11, 99, 77])
    expect(codes.map(code => cmap.unicode(code))).toEqual(['A', 'a', 'b', 'Ω', 'd'])
    expect(cmap.wMode).toBe(1)
  })

  it('inherits mappings and lets a child CMap override them', () => {
    const parent = parsePdfCMap(encode(`
      1 begincodespacerange <00> <FF> endcodespacerange
      1 begincidchar <41> 1 endcidchar
      1 beginbfchar <41> <0041> endbfchar
    `))
    const child = parsePdfCMap(encode(`
      1 begincidchar <41> 2 endcidchar
      1 beginbfchar <41> <0042> endbfchar
    `), parent)
    const code = child.decode(new Uint8Array([0x41]))[0]!
    expect(child.cid(code)).toBe(2)
    expect(child.unicode(code)).toBe('B')
  })

  it('resolves an in-stream usecmap base by name', () => {
    const child = parsePdfCMap(encode(`
      /Identity-H usecmap
      1 begincidchar <0041> 7 endcidchar
    `), null, name => {
      expect(name).toBe('Identity-H')
      return identityPdfCMap(false)
    })
    const code = child.decode(new Uint8Array([0, 0x41]))[0]!
    expect(child.cid(code)).toBe(7)
  })

  it('keeps the CMap source width strict outside simple font extraction', () => {
    const data = encode('1 begincodespacerange <0000> <FFFF> endcodespacerange 1 beginbfchar <41> <0041> endbfchar')
    expect(() => parsePdfCMap(data)).toThrow(/mapping source is outside/)
  })

  it('binds singleton and range mappings to the full byte domain without changing an inherited table', () => {
    const parent = parsePdfCMap(encode(`
      1 begincodespacerange <0000> <FFFF> endcodespacerange
      1 beginbfchar <00> <0061> endbfchar
      1 beginbfrange <00FE> <00FF> [<0062> <0063>] endbfrange
    `), null, undefined, true)
    const child = parsePdfCMap(encode('1 beginbfchar <FF> <0064> endbfchar'), parent, undefined, true)
    const codes = child.decode(Uint8Array.of(0, 254, 255))
    expect(codes.map(c => child.unicode(c))).toEqual(['a', 'b', 'd'])
    expect(parent.unicode(codes[2]!)).toBe('c')
  })

  it.each([
    ['2 beginbfrange <41> <42> <0041> <0041> <0042> <0061> endbfrange', /conflicting/],
    ['1 beginbfchar <0141> <0041> endbfchar', /byte domain/],
    ['1 beginbfrange <00FF> <0100> <0041> endbfrange', /byte domain/],
    ['2 beginbfchar <41> <0041> <0041> <0042> endbfchar', /conflicting/],
    ['1 beginbfrange <41> <42> [<0041>] endbfrange', /array length/],
    ['1 beginbfchar <41> <00> endbfchar', /complete UTF-16BE/],
  ] as const)('rejects invalid simple font mappings in %s', (body, error) => {
    const data = encode('1 begincodespacerange <0000> <FFFF> endcodespacerange ' + body)
    expect(() => parsePdfCMap(data, null, undefined, true)).toThrow(error)
  })

  it.each(['<00> <FF> <0000> <FFFF>', '<00> <7F> <8140> <9FFC>'])('keeps mixed declared spaces %s distinct', spaces => {
    const cmap = parsePdfCMap(encode(`2 begincodespacerange ${spaces} endcodespacerange
      1 beginbfchar <0041> <03A9> endbfchar`), null, undefined, true)
    expect(cmap.decode(Uint8Array.of(65, 160)).map(code => cmap.unicode(code))).toEqual(['Ω', null])
  })

  it('binds a named base once per child without mutating its multibyte definitions', () => {
    const base = parsePdfCMap(encode(`
      1 begincodespacerange <0000> <FFFF> endcodespacerange
      2 beginbfchar <0041> <0061> <0141> <007A> endbfchar
      2 beginbfrange <0042> <0043> <0062> <00FF> <0101> <0020> endbfrange
    `))
    const child = parsePdfCMap(encode('/Base usecmap 1 beginbfrange <42> <42> <0058> endbfrange'), null, () => base, true)
    expect(child.decode(Uint8Array.of(65, 66, 67)).map(code => child.unicode(code))).toEqual(['a', 'X', 'c'])
    expect(base.unicode(base.decode(Uint8Array.of(0, 66))[0]!)).toBe('b')
    expect(base.unicode(base.decode(Uint8Array.of(1, 65))[0]!)).toBe('z')
    expect(child.unicode(child.decode(Uint8Array.of(255))[0]!)).toBe(' ')
  })

  it('gives bfchar precedence over ranges and applies later definitions within each kind', () => {
    const map = parsePdfCMap(encode(`
      1 begincodespacerange <00> <FF> endcodespacerange
      2 beginbfchar <41> <0041> <41> <0061> endbfchar
      2 beginbfrange <41> <42> <0042> <42> <42> <0062> endbfrange
    `), null, undefined, true)
    expect(map.decode(Uint8Array.of(65, 66)).map(code => map.unicode(code))).toEqual(['a', 'b'])
  })

  it.each(['<41>', '<0041>'])('retains equal aliases when overriding a range of width %s', source => {
    const cmap = parsePdfCMap(encode(`
      1 begincodespacerange <0000> <FFFF> endcodespacerange
      3 beginbfrange
        <41> <41> <0041>
        <0041> <0041> <0041>
        ${source} ${source} <0061>
      endbfrange
    `), null, undefined, true)
    expect(cmap.unicode(cmap.decode(Uint8Array.of(65))[0]!)).toBe('a')
  })

  it('retains the declared numeric limits when binding a simple font', () => {
    const data = encode('1 begincodespacerange <0020> <007F> endcodespacerange 1 beginbfchar <80> <0041> endbfchar')
    expect(() => parsePdfCMap(data, null, undefined, true)).toThrow(/mapping source is outside/)
  })

  it('rejects malformed code spaces and byte sequences outside them', () => {
    expect(() => parsePdfCMap(encode('1 begincodespacerange <00> <FF>'))).toThrow(/endcodespacerange/)
    expect(() => parsePdfCMap(encode(`
      2 begincodespacerange <00> <7F> <70> <FF> endcodespacerange
    `))).toThrow(/overlapping code-space/)
    expect(() => identityPdfCMap(false).decode(new Uint8Array([0x00]))).toThrow(/outside every code-space/)
  })
})
