// Builds docs/index.html (the GitHub Pages site) from page.html + engine.js + ui.js.
// Run: node app/build.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const page = readFileSync(join(here, 'page.html'), 'utf8')
  .replace('/*ENGINE*/', () => readFileSync(join(here, 'engine.js'), 'utf8'))
  .replace('/*UI*/', () => readFileSync(join(here, 'ui.js'), 'utf8'));
mkdirSync(join(here, '..', 'docs'), { recursive: true });
writeFileSync(join(here, '..', 'docs', 'index.html'), page);
console.log('wrote docs/index.html', page.length, 'bytes');
