// Packs the 3D wheel with only the parts of three.js it uses. Runs before every start.
import { build } from 'esbuild';
await build({ entryPoints: ['public/wheel.js'], outfile: 'public/wheel.min.js', bundle: true, minify: true, format: 'esm', target: 'es2022', logLevel: 'warning',
  plugins: [{ name: 'three', setup(b) { b.onResolve({ filter: /^\/vendor\/three\// }, () => b.resolve('three', { kind: 'import-statement', resolveDir: process.cwd() })); } }] });
