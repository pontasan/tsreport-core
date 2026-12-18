// Run against a built package. Reports source reads separately from elapsed time.
import { performance } from 'node:perf_hooks'
import { readFileSync } from 'node:fs'
import { createReport, Font, TextMeasurer } from '../dist/node.js'
import assert from 'node:assert/strict'

const file = readFileSync(new URL('../tests/fixtures/fonts/NotoSansJP-Regular.otf', import.meta.url))
const fontMap = new Map([
  ['default', new TextMeasurer(Font.load(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)))],
])
for (const [count, shaped] of [
  [720, false],
  [10000, false],
  [100000, false],
  [10000, true],
]) {
  let reads = 0
  const rows = Array.from({ length: count }, (_, id) => ({
    get value() {
      reads++
      return id
    },
  }))
  const template = {
    layoutMode: 'flow',
    page: { width: 300, height: 200 },
    bands: {
      title: {
        height: 0,
        elements: [
          {
            type: 'table',
            x: 0,
            y: 0,
            width: 300,
            height: 0,
            columns: [{ width: 300 }],
            headerRows: [{ height: 20, cells: [{ text: 'Header' }] }],
            detailRows: [{ height: 20, cells: [{ expression: 'field.value' }] }],
          },
        ],
      },
    },
  }
  const start = performance.now()
  const doc = createReport(template, { rows }, shaped ? fontMap : undefined)
  const elapsed = performance.now() - start
  assert.equal(doc.pages.length, Math.ceil(count / 9))
  assert.equal(reads, count)
  let next = 0
  for (const page of doc.pages) {
    const table = page.children[0]
    assert.ok(table.height <= 200)
    for (const row of table.children.slice(1)) {
      assert.equal(row.children[0].children[0].text, String(next++))
    }
  }
  assert.equal(next, count)
  console.log({
    count,
    reads,
    shaped,
    pages: doc.pages.length,
    milliseconds: Math.round(elapsed),
    rssMiB: Math.round(process.memoryUsage().rss / 1048576),
  })
}
