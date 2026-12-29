import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/browser.ts', 'src/node.ts', 'src/pdf-image-worker.ts', 'src/pdf-batch.ts', 'src/pdf-page-worker.ts'],
  format: ['esm', 'cjs'],
  dts: false,
  shims: true,
  minify: true,
  sourcemap: false,
  clean: true,
  target: 'es2020',
});
