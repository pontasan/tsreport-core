import type { DxfGroup } from './groups.js'

export function legacy(version: string): boolean {
  return !!version && (!/^AC\d{4}$/.test(version) || version < 'AC1021')
}

// Pure TypeScript 0x80..0xFF tables for legacy DOS code pages not guaranteed in WHATWG TextDecoder.
const singleByteHighTables: Readonly<Record<string, string>> = {
  'dos-437': 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  'dos-850': 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø×ƒáíóúñÑªº¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ðÐÊËÈıÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµþÞÚÛÙýÝ¯´\u00ad±‗¾¶§÷¸°¨·¹³²■\u00a0',
  'dos-852': 'ÇüéâäůćçłëŐőîŹÄĆÉĹĺôöĽľŚśÖÜŤťŁ×čáíóúĄąŽžĘę¬źČş«»░▒▓│┤ÁÂĚŞ╣║╗╝Żż┐└┴┬├─┼Ăă╚╔╩╦╠═╬¤đĐĎËďŇÍÎě┘┌█▄ŢŮ▀ÓßÔŃńňŠšŔÚŕŰýÝţ´\u00ad˝˛ˇ˘§÷¸°¨˙űŘř■\u00a0',
  'dos-855': 'ђЂѓЃёЁєЄѕЅіїЇјЈљЉњЊћЋќЌўЎџЏюЮъЪаАбБцЦдДеЕфФгГ«»░▒▓│┤хХиИ╣║╗╝йЙ┐└┴┬├─┼кК╚╔╩╦╠═╬¤лЛмМнНоОпП┘┌█▄рР▀сСтТуУжЖвВьЬ№‐зЗшШэЭщЩчЧ§″фабв■\u00a0',
  'dos-857': 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùİÖÜø£ØŞşáíóúñÑĞğ¿®¬½¼¡«»░▒▓│┤ÁÂÀ©╣║╗╝¢¥┐└┴┬├─┼ãÃ╚╔╩╦╠═╬¤ºªÊËÈ\ufffdÍÎÏ┘┌█▄¦Ì▀ÓßÔÒõÕµ\ufffd×ÚÛÙìÿ¯´\u00ad±\ufffd¾¶§÷¸°¨·¹³²■\u00a0',
  'dos-860': 'ÇüéâãàÁçêÊèÍÔìÃÂÉÀÈôõòÚùÌÖÜ¢£Ù₧ÓáíóúñÑªº¿Ò¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  'dos-861': 'ÇüéâäàåçêëèÐðÞÄÅÉæÆôöþûÝýÖÜø£Ø₧ƒáíóúÁÍÓÚ¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  'dos-863': 'ÇüéâÂà¶çêëèïî‗À§ÉÈÊôËÏûù¤ÔÜ¢£ÙÛƒ¦´óú¨¸³¯Î⌐¬½¼¾«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  'dos-865': 'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜø£Ø₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u00a0',
  'dos-869': '◌◌◌◌◌◌Ά◌·¬¦‘’Έ―ΉΊΪΌ◌◌ΎΫ©Ώ²³ά£έήίϊΐόύΑΒΓΔΕΖΗΘΙΚ«»░▒▓│┤ΛΜΝΞ╣║╗╝ΟΠ┐└┴┬├─┼ΡΣ╚╔╩╦╠═╬ΤΥΦΧΨΩαβγδε┘┌█▄ζη▀θικλμνξοπρσςτ΄\u00ad±υφχ§ψ΅°¨ωϋΰώ■\u00a0',
  'iso-8859-1': Array.from({ length: 128 }, (_, i) => String.fromCharCode(0x80 + i)).join(''),
}

export function encoding(version: string, page: string, explicit?: string): string {
  if (version && !legacy(version)) return 'utf-8'
  if (explicit) return normalizeEncodingName(explicit)
  if (!version && !page) return 'utf-8'
  return normalizeEncodingName(page)
}

function normalizeEncodingName(page: string): string {
  const name = page.trim().toUpperCase()
  if (name === '' || name === 'ANSI_1252') return 'windows-1252'
  if (/^ANSI_125[0-8]$/.test(name)) return 'windows-' + name.slice(5)
  const isoMatch = /^(?:ISO[-_]?8859[-_]|8859[-_])(\d{1,2})$/.exec(name)
  if (isoMatch) {
    const part = Number(isoMatch[1])
    if (part === 1) return 'iso-8859-1'
    if (part === 11) return 'windows-874'
    if (part >= 2 && part <= 16 && part !== 12) return 'iso-8859-' + part
  }
  switch (name) {
    case 'ASCII': case 'US_ASCII': case 'US-ASCII': return 'ascii'
    case 'ANSI_932': case 'DOS932': case 'SHIFT_JIS': case 'SHIFT-JIS': case 'SJIS': return 'shift_jis'
    case 'ANSI_936': case 'DOS936': case 'GBK': case 'GB2312': return 'gbk'
    case 'ANSI_949': case 'DOS949': case 'EUC-KR': case 'KSC5601': return 'euc-kr'
    case 'ANSI_950': case 'DOS950': case 'BIG5': return 'big5'
    case 'ANSI_1361': case 'JOHAB': return 'johab'
    case 'ANSI_874': case 'TIS-620': return 'windows-874'
    case 'DOS437': case 'PC437': case 'CP437': case 'IBM437': return 'dos-437'
    case 'DOS850': case 'CP850': case 'IBM850': return 'dos-850'
    case 'DOS852': case 'CP852': case 'IBM852': return 'dos-852'
    case 'DOS855': case 'CP855': case 'IBM855': return 'dos-855'
    case 'DOS857': case 'CP857': case 'IBM857': return 'dos-857'
    case 'DOS860': case 'CP860': case 'IBM860': return 'dos-860'
    case 'DOS861': case 'CP861': case 'IBM861': return 'dos-861'
    case 'DOS863': case 'CP863': case 'IBM863': return 'dos-863'
    case 'DOS865': case 'CP865': case 'IBM865': return 'dos-865'
    case 'DOS866': case 'CP866': case 'IBM866': return 'ibm866'
    case 'DOS869': case 'CP869': case 'IBM869': return 'dos-869'
    case 'MACINTOSH': case 'MAC-ROMAN': case 'MACROMAN': return 'macintosh'
    case 'UTF-8': case 'UTF8': case 'ANSI_65001': return 'utf-8'
    default: return name.toLowerCase()
  }
}

const windowsSpecial = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ'
export function latinBytes(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192))
  return s
}

// KS C 5601-1992 Annex 3 (CP1361 / JOHAB) 5-bit Jamo index tables for modern Hangul syllables (U+AC00..U+D7A3).
const JOHAB_JUNGSEONG = new Int8Array(32).fill(-1)
;[3, 4, 5, 6, 7, 10, 11, 12, 13, 14, 15, 18, 19, 20, 21, 22, 23, 26, 27, 28, 29].forEach((code, idx) => {
  JOHAB_JUNGSEONG[code] = idx
})
const JOHAB_JONGSEONG = new Int8Array(32).fill(-1)
;[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29].forEach((code, idx) => {
  JOHAB_JONGSEONG[code] = idx
})

function decodeJohabBytes(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i++) {
    const b1 = bytes[i]!
    if (b1 < 0x80) {
      out += String.fromCharCode(b1)
      continue
    }
    if (i + 1 >= bytes.length) throw new TypeError('Truncated JOHAB multibyte sequence')
    const b2 = bytes[++i]!
    if (b1 >= 0x84 && b1 <= 0xd3 && ((b2 >= 0x41 && b2 <= 0x7e) || (b2 >= 0x81 && b2 <= 0xfe))) {
      const word = (b1 << 8) | b2
      const cho = ((word >> 10) & 0x1f) - 2
      const jung = JOHAB_JUNGSEONG[(word >> 5) & 0x1f]!
      const jong = JOHAB_JONGSEONG[word & 0x1f]!
      if (cho >= 0 && cho < 19 && jung >= 0 && jong >= 0) {
        out += String.fromCharCode(0xac00 + (cho * 21 + jung) * 28 + jong)
        continue
      }
    }
    out += new TextDecoder('euc-kr', { fatal: true }).decode(Uint8Array.of(b1, b2))
  }
  return out
}

export function decodeBytes(bytes: Uint8Array, charset: string): string {
  if (charset === 'ascii') {
    for (let i = 0; i < bytes.length; i++) {
      if (bytes[i]! > 0x7f) throw new TypeError('Non-ASCII byte in ASCII DXF stream')
    }
    return latinBytes(bytes)
  }
  if (charset === 'johab') {
    return decodeJohabBytes(bytes)
  }
  if (charset === 'windows-1252') {
    return latinBytes(bytes).replace(/[\x80-\x9f]/g, c => windowsSpecial[c.charCodeAt(0) - 128]!)
  }
  const high = singleByteHighTables[charset]
  if (high !== undefined) {
    let out = ''
    for (let i = 0; i < bytes.length; i++) {
      const b = bytes[i]!
      if (b < 0x80) out += String.fromCharCode(b)
      else {
        const ch = high[b - 0x80]!
        if (ch === '\ufffd') throw new TypeError('Unmapped byte 0x' + b.toString(16) + ' in ' + charset)
        out += ch
      }
    }
    return out
  }
  return new TextDecoder(charset, { fatal: true, ignoreBOM: true }).decode(bytes)
}

// CIF uses UTF-16 code units, so a supplementary scalar occupies two escapes.
function escapeUnit(ch: string): string {
  return '\\U+' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')
}

export function decodeDxfText(value: string): string {
  return value.replace(/\\(?:U\+([0-9A-Fa-f]{4})|M\+([1-5])([0-9A-Fa-f]{4}))/g,
    (_, unicode: string | undefined, page: string, hex: string) => {
      if (unicode !== undefined) return String.fromCharCode(parseInt(unicode, 16))
      const charset = ['', 'shift_jis', 'big5', 'euc-kr', 'euc-kr', 'gbk'][Number(page)]!
      const n = parseInt(hex, 16)
      return decodeBytes(n < 256 ? Uint8Array.of(n) : Uint8Array.of(n >> 8, n & 255), charset)
    })
}

// Preserve source escape spelling and code-page aliases only for unchanged
// strings. Escape changed legacy strings instead of substituting characters.
const original = new WeakMap<DxfGroup, { value: string, text: string, charset: string, bytes?: Uint8Array }>()
export function unpackString(group: DxfGroup, charset: string, fromBytes: boolean, ascii: boolean): void {
  let text = group.value as string
  let bytes: Uint8Array | undefined
  if (fromBytes && /[^\x00-\x7f]/.test(text)) {
    bytes = Uint8Array.from(text, c => c.charCodeAt(0))
    text = decodeBytes(bytes, charset)
  }
  // A multibyte trail byte can be 0x5e. Decode it before looking for carets.
  if (ascii) {
    const unescaped = text.replace(/\^([ @-_])/g, (_, ch: string) =>
      ch === ' ' ? '^' : String.fromCharCode(ch.charCodeAt(0) - 64))
    if (unescaped !== text) bytes = undefined
    text = unescaped
  }
  const value = text.includes('\\') ? decodeDxfText(text) : text
  if (value !== text || (bytes && charset !== 'utf-8')) original.set(group, { value, text, charset, bytes })
  group.value = value
}

export function packString(group: DxfGroup, charset: string): string {
  const value = group.value as string
  const source = original.get(group)
  if (source && source.value === value && source.charset === charset &&
      (charset === 'utf-8' || !/[^\x00-\x7f]/.test(source.text))) return source.text
  const protectedText = value.replace(/\\(?=[UM]\+[0-9A-Fa-f]{4})/g, '\\U+005C')
  if (charset !== 'utf-8') return protectedText.replace(/[^\x00-\x7F]/g, escapeUnit)
  if (/[\uD800-\uDFFF]/u.test(protectedText)) throw new RangeError('Unpaired surrogate in DXF string')
  return protectedText
}

const encoder = new TextEncoder()
export function stringBytes(group: DxfGroup, charset: string): Uint8Array {
  const source = original.get(group)
  if (source?.bytes && source.value === group.value && source.charset === charset) return source.bytes
  // Binary strings are zero-terminated. Only the payload's embedded zero
  // is encoded as a Unicode escape, after protecting literal escape sequences.
  return encoder.encode(packString(group, charset).replace(/\0/g, '\\U+0000'))
}
