import { spawnSync } from 'node:child_process'
import { testPython } from './test-python.mjs'

function check(command, args, hint) {
  const result = spawnSync(command, args, { encoding: 'utf8' })
  if (result.status === 0) return
  console.error(result.error?.message ?? result.stderr.trim())
  console.error(hint)
  process.exitCode = 1
}

check(testPython, ['-c', 'from brotli import Decompressor; from fontTools import subset; from fontTools.ttLib import TTFont, TTCollection'],
  process.env.PYTHON
    ? 'Check PYTHON=' + testPython + ' and its fontTools and Brotli installations. To use the project environment, unset PYTHON and run npm run setup:tests.'
    : 'The font tests require Python 3 with venv, fontTools and Brotli. Run npm run setup:tests.')
check(process.env.CMAKE ?? 'cmake', ['--version'], 'Install CMake for the WOFF2 tests or set CMAKE to its executable.')
