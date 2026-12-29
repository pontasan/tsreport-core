export function adler32(data: Uint8Array, previous = 1): number {
  let a = previous & 65535
  let b = previous >>> 16
  // Reduce both sums at the Adler-32 NMAX boundary.
  for (let i = 0; i < data.length;) {
    const end = Math.min(i + 5552, data.length)
    // Four samples contribute 4a + 4x0 + 3x1 + 2x2 + x3 to b.
    for (; i + 3 < end; i += 4) {
      const x0 = data[i]!, x1 = data[i + 1]!, x2 = data[i + 2]!, x3 = data[i + 3]!
      b += 4 * (a + x0) + 3 * x1 + 2 * x2 + x3
      a += x0 + x1 + x2 + x3
    }
    for (; i < end; i++) {
      a += data[i]!
      b += a
    }
    a %= 65521
    b %= 65521
  }
  return ((b << 16) | a) >>> 0
}
