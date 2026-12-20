// Exact 0xA0..0xFF tables for ISO 8859-2..9 (\PB\..\PI\ in ISO 10303-21 Table 2).
// \PA\ (ISO 8859-1) maps 0xA0..0xFF directly to U+00A0..U+00FF.
const ISO_8859_G1: Readonly<Record<string, string>> = {
  B: '\u00a0Ą˘Ł¤ĽŚ§¨ŠŞŤŹ\u00adŽŻ°ą˛ł´ľśˇ¸šşťź˝žżŔÁÂĂÄĹĆÇČÉĘËĚÍÎĎĐŃŇÓÔŐÖ×ŘŮÚŰÜÝŢßŕáâăäĺćçčéęëěíîďđńňóôőö÷řůúűüýţ˙',
  C: '\u00a0Ħ˘£¤\ufffdĤ§¨İŞĞĴ\u00ad\ufffdŻ°ħ²³´µĥ·¸ışğĵ½\ufffdżÀÁÂ\ufffdÄĊĈÇÈÉÊËÌÍÎÏ\ufffdÑÒÓÔĠÖ×ĜÙÚÛÜŬŜßàáâ\ufffdäċĉçèéêëìíîï\ufffdñòóôġö÷ĝùúûüŭŝ˙',
  D: '\u00a0ĄĸŖ¤ĨĻ§¨ŠĒĢŦ\u00adŽ¯°ą˛ŗ´ĩļˇ¸šēģŧŊžŋĀÁÂÃÄÅÆĮČÉĘËĖÍÎĪĐŅŌĶÔÕÖ×ØŲÚÛÜŨŪßāáâãäåæįčéęëėíîīđņōķôõö÷øųúûüũū˙',
  E: '\u00a0ЁЂЃЄЅІЇЈЉЊЋЌ\u00adЎЏАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюя№ёђѓєѕіїјљњћќ§ўџ',
  F: '\u00a0\ufffd\ufffd\ufffd¤\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd،\u00ad\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd؛\ufffd\ufffd\ufffd؟\ufffdءآأؤإئابةتثجحخدذرزسشصضطظعغ\ufffd\ufffd\ufffd\ufffd\ufffdـفقكلمنهوىيًٌٍَُِّْ\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd',
  G: '\u00a0‘’£€₯¦§¨©ͺ«¬\u00ad\ufffd―°±²³΄΅Ά·ΈΉΊ»Ό½ΎΏΐΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡ\ufffdΣΤΥΦΧΨΩΪΫάέήίΰαβγδεζηθικλμνξοπρςστυφχψωϊϋόύώ\ufffd',
  H: '\u00a0\ufffd¢£¤¥¦§¨©×«¬\u00ad®¯°±²³´µ¶·¸¹÷»¼½¾\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd\ufffd‗אבגדהוזחטיךכלםמןנסעףפץצקרשת\ufffd\ufffd\u200e\u200f\ufffd',
  I: '\u00a0¡¢£¤¥¦§¨©ª«¬\u00ad®¯°±²³´µ¶·¸¹º»¼½¾¿ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏĞÑÒÓÔÕÖ×ØÙÚÛÜİŞßàáâãäåæçèéêëìíîïğñòóôõö÷øùúûüışÿ',
}

function decodeG1Byte(byte: number, page: string): string {
  if (byte < 0xa0 || byte > 0xff || page === 'A') return String.fromCharCode(byte)
  const table = ISO_8859_G1[page]
  if (!table) throw new SyntaxError('Unknown STEP alphabet directive \\P' + page + '\\')
  const mapped = table[byte - 0xa0]!
  if (mapped === '\ufffd') throw new SyntaxError('Undefined code point 0x' + byte.toString(16) + ' in \\P' + page + '\\')
  return mapped
}

function stripWrappedNewlines(s: string): string {
  return s.indexOf('\n') < 0 && s.indexOf('\r') < 0 ? s : s.replace(/[\r\n]+/g, '')
}

/**
 * Decode the interior of a STEP `'...'` literal (after `''` has already been unescaped to `'`
 * or with raw interior content passed directly from the lexer).
 */
export function decodeStepStringContent(rawInterior: string): string {
  const clean = stripWrappedNewlines(rawInterior)
  let out = ''
  let page = 'A'
  let i = 0
  while (i < clean.length) {
    const ch = clean[i]!
    if (ch === "'") {
      if (clean[i + 1] !== "'") {
        throw new SyntaxError('Unescaped single quote inside STEP string literal')
      }
      out += "'"
      i += 2
      continue
    }
    if (ch !== '\\') {
      out += ch
      i++
      continue
    }
    // Control directives per ISO 10303-21 Clause 6.4.3.
    const next = clean[i + 1]
    if (next === '\\') {
      out += '\\'
      i += 2
      continue
    }
    if (next === 'S' && clean[i + 2] === '\\') {
      const k = i + 3
      const target = clean[k]
      if (!target) throw new SyntaxError('Truncated STEP \\S\\ directive')
      if (target === "'") {
        if (clean[k + 1] !== "'") throw new SyntaxError('Unescaped quote in STEP \\S\\ directive')
        out += decodeG1Byte(0x27 + 128, page)
        i = k + 2
        continue
      }
      const code = target.charCodeAt(0)
      if (code < 0x20 || code > 0x7e) throw new SyntaxError('Invalid STEP \\S\\ operand')
      out += decodeG1Byte(code + 128, page)
      i = k + 1
      continue
    }
    if (next === 'P') {
      const codePage = clean[i + 2]
      if (!codePage || !/^[A-I]$/.test(codePage) || clean[i + 3] !== '\\') {
        throw new SyntaxError('Invalid STEP \\P*\\ alphabet directive')
      }
      page = codePage
      i += 4
      continue
    }
    if (next === 'X') {
      const mode = clean[i + 2]
      if (mode === '\\') {
        const hex = clean.slice(i + 3, i + 5)
        if (!/^[0-9A-Fa-f]{2}$/.test(hex)) throw new SyntaxError('Invalid STEP \\X\\HH directive')
        out += decodeG1Byte(parseInt(hex, 16), page)
        i += 5
        continue
      }
      if ((mode === '2' || mode === '4') && clean[i + 3] === '\\') {
        const end = clean.indexOf('\\X0\\', i + 4)
        if (end < 0) throw new SyntaxError('Unterminated STEP \\X' + mode + '\\ directive (missing \\X0\\)')
        const hex = clean.slice(i + 4, end)
        const unitDigits = mode === '2' ? 4 : 8
        if (hex.length === 0 || hex.length % unitDigits !== 0 || /[^0-9A-Fa-f]/.test(hex)) {
          throw new SyntaxError('Invalid hex payload in STEP \\X' + mode + '\\ directive')
        }
        if (mode === '2') {
          const units: number[] = []
          for (let p = 0; p < hex.length; p += 4) {
            units.push(parseInt(hex.slice(p, p + 4), 16))
          }
          for (let p = 0; p < units.length; p += 4096) {
            out += String.fromCharCode(...units.slice(p, p + 4096))
          }
        } else {
          for (let p = 0; p < hex.length; p += 8) {
            const cp = parseInt(hex.slice(p, p + 8), 16)
            if (cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
              throw new RangeError('Invalid Unicode scalar in STEP \\X4\\ directive: 0x' + cp.toString(16))
            }
            out += String.fromCodePoint(cp)
          }
        }
        i = end + 4
        continue
      }
    }
    throw new SyntaxError('Unrecognized STEP string escape sequence at offset ' + i)
  }
  return out
}

function hexPad(value: number, width: number): string {
  return value.toString(16).toUpperCase().padStart(width, '0')
}

/**
 * Format a JavaScript string as an ISO 10303-21 `'...'` literal.
 * Rejects unpaired UTF-16 surrogates in all modes.
 */
export function encodeStepString(value: string, mode: 'ascii' | 'utf8' = 'ascii'): string {
  let out = "'"
  let i = 0
  while (i < value.length) {
    const first = value.charCodeAt(i)
    if (first >= 0xd800 && first <= 0xdbff) {
      const second = value.charCodeAt(i + 1)
      if (!(second >= 0xdc00 && second <= 0xdfff)) {
        throw new RangeError('Unpaired high surrogate in STEP string')
      }
      if (mode === 'utf8') {
        out += value.slice(i, i + 2)
        i += 2
        continue
      }
      // Coalesce consecutive supplementary scalars into a single \X4\...\X0\ block.
      out += '\\X4\\'
      while (i < value.length) {
        const hi = value.charCodeAt(i)
        if (!(hi >= 0xd800 && hi <= 0xdbff)) break
        const lo = value.charCodeAt(i + 1)
        if (!(lo >= 0xdc00 && lo <= 0xdfff)) throw new RangeError('Unpaired high surrogate in STEP string')
        const cp = ((hi - 0xd800) << 10) + (lo - 0xdc00) + 0x10000
        out += hexPad(cp, 8)
        i += 2
      }
      out += '\\X0\\'
      continue
    }
    if (first >= 0xdc00 && first <= 0xdfff) {
      throw new RangeError('Unpaired low surrogate in STEP string')
    }
    if (first === 0x27) {
      out += "''"
      i++
    } else if (first === 0x5c) {
      out += '\\\\'
      i++
    } else if (first < 0x20 || first === 0x7f) {
      out += '\\X\\' + hexPad(first, 2)
      i++
    } else if (first < 0x80 || mode === 'utf8') {
      out += value[i]!
      i++
    } else {
      // Coalesce consecutive BMP non-ASCII characters into a single \X2\...\X0\ block.
      out += '\\X2\\'
      while (i < value.length) {
        const code = value.charCodeAt(i)
        if (code < 0x80 || code >= 0xd800) break
        out += hexPad(code, 4)
        i++
      }
      out += '\\X0\\'
    }
  }
  return out + "'"
}
