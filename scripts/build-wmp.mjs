// Run from the repository root with a checkout of wmp-legacy-visualizers.
// Keep only the XP-era effects. No third-party plug-ins or Spotify client.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const upstream = resolve(process.argv[2]);
const rev = 'cc79d5f28640d6c00926e9a90c039f645f59b03f';
if (execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim() !== rev)
  throw Error('Check out ' + rev);
const src = resolve(upstream, 'visualizers/src');
const index = readFileSync(resolve(src, 'index.ts'), 'utf8')
  .replace(/import '\.\/musical\/plus';[^]*?export \{ A \};/, '')
  .replace(/export \{ pictureFromRGBA.*$/m, '')
  .replace(/  \/\/ Microsoft's downloadable packs[^]*?\n\];/, '];')
  .replace(/const PLUS:[^]*?function makeRaw/, 'const PLUS = {};\nfunction makeRaw')
  .replace(/  const P = PLUS\[kind\];[^]*?  return new \(A.Engine/, '  return new (A.Engine')
  .replace(/^if .*RefDevice.*$/gm, '');
const input = index + `
import { createAnalyserSource } from './audio/analyser';
window.XPVisuals = { createEngine, makeLevel, PRESETS, createAnalyserSource };
`;
const bundle = execFileSync('esbuild', ['--bundle', '--minify', '--loader=ts', '--target=es2020', '--format=iife'],
  {cwd:src, input, encoding:'utf8', maxBuffer:4000000});
const license = readFileSync(resolve(upstream, 'LICENSE'), 'utf8');
writeFileSync('assets/era/visualizations.js',
  '/*! wmp-legacy-visualizers @ ' + rev + ' (XP subset, see scripts/build-wmp.mjs)\n' + license + '*/\n' + bundle);
