// Verify the built React site has one coherent versioned screenshot set,
// bundled Inter fonts, the canonical URL, and no legacy product references.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, 'dist');
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const shotsSource = readFileSync(join(here, 'src/shots.ts'), 'utf8');
const cssSource = readFileSync(join(here, 'src/styles.css'), 'utf8');

const versionMatch = shotsSource.match(/SHOTS_VERSION\s*=\s*'([^']+)'/);
if (!versionMatch) {
  throw new Error('Expected SHOTS_VERSION in src/shots.ts');
}
const version = versionMatch[1];

const shotNames = [...shotsSource.matchAll(/name:\s*'([^']+)'/g)].map(([, name]) => name);
if (!shotNames.length) {
  throw new Error('Expected at least one screenshot entry in src/shots.ts');
}
for (const name of shotNames) {
  const shotPath = join(dist, 'shots', version, `${name}.webp`);
  if (!existsSync(shotPath)) {
    throw new Error(`Missing or mismatched Sabr screenshot in dist/: ${name}`);
  }
}

const fonts = [...cssSource.matchAll(/url\('(\/fonts\/[^']+)'\)/g)].map(([, url]) => url);
if (!fonts.length || !fonts.every((url) => existsSync(join(dist, url.slice(1))))) {
  throw new Error('Missing bundled Inter font asset referenced in src/styles.css');
}

if (!html.includes('href="https://sabr.silsilalabs.com/"')) {
  throw new Error('Expected canonical URL https://sabr.silsilalabs.com/ in dist/index.html');
}

const assetFiles = readdirSync(join(dist, 'assets')).map((file) =>
  readFileSync(join(dist, 'assets', file), 'utf8'),
);
const bundleText = [html, ...assetFiles].join('\n');
if (/sabr-med-tracker|sabr\.danishali\.dev|nunito/i.test(bundleText)) {
  throw new Error('Found legacy sabr-med-tracker, sabr.danishali.dev, or Nunito reference in website assets');
}

console.log(`Verified dist/ with ${shotNames.length} native Sabr screenshots from v${version}`);
