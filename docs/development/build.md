# Build and test from source

Use `npm install tsreport-core` in an application. The following commands are for contributors working at the root of a source checkout.

## Build

Use Node.js and npm. The build generates ESM, CommonJS and TypeScript declarations in `dist/` and checks the public types.

```sh
npm ci
npm run build
```

## Run the full suite

Install Python 3 with venv and pip, CMake, a C++ compiler, and the Brotli development headers and libraries. The WOFF2 tests compile a reference codec. The first test run downloads font and Unicode fixtures.

```sh
npm run setup:tests
npm test
```

The setup command creates `.venv` and installs fontTools and Brotli there. Run it once per checkout. No activation is required. The package has no Python runtime dependency.

All Python tests use the same interpreter. An explicit `PYTHON` selects a managed interpreter with both modules installed. Otherwise the tests use the checkout's virtual environment when configured, or the system Python in an unconfigured checkout. Unset `PYTHON` to use the project environment. Set `CMAKE` to select a specific CMake executable.

Run `npm run pretest` to check Python imports and CMake without starting Vitest. The suite also uses platform tools and fonts for reference comparisons. These include FreeType and pkg-config, HarfBuzz, OpenSSL, PDF utilities, image codecs, and Swift and CoreText on macOS. Check the test summary for platform-dependent skips.

## Verify a release

```sh
npm run prepublishOnly
```

This runs type checking, the full test suite and the build without publishing. When the release is approved, the maintainer runs `npm publish`, which repeats the checks before uploading the package.
