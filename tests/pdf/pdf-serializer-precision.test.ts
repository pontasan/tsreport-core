import { describe, expect, it } from 'vitest'
import { formatPdfNumber, serializePdfValue } from '../../src/pdf/pdf-serializer.js'

describe('PDF numeric serialization', () => {
  it('retains nonzero shading boundaries through serialization', () => {
    expect(serializePdfValue([4.35009e-7, 0.999999])).toBe('[0.000000435009 0.999999]')
  })
  it('round trips finite values in plain decimal notation', () => {
    for (const n of [-0, 0.125, 7.123456789, -8.6e-12, 1e21, -1.234e23, Number.MIN_VALUE]) {
      const s = formatPdfNumber(n)
      expect(s).toMatch(/^-?\d+(\.\d+)?$/)
      expect(Number(s)).toBe(n === 0 ? 0 : n)
    }
    expect(() => formatPdfNumber(Infinity)).toThrow(/finite/)
  })
})
