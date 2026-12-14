/**
 * Turns a snapshot build into one HTML file: script, styles and fonts inline, so it
 * opens from a phone's download folder with no server and no network.
 */
import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';

const dist = process.argv[2] ?? 'dist-snapshot';
const outFile = process.argv[3] ?? '../nexastore-preview.html';

let html = await readFile(path.join(dist, 'index.html'), 'utf8');
const assets = await readdir(path.join(dist, 'assets'));
const jsFile = assets.find((name) => name.endsWith('.js'));
const cssFile = assets.find((name) => name.endsWith('.css'));

let css = await readFile(path.join(dist, 'assets', cssFile), 'utf8');
for (const font of await readdir(path.join(dist, 'fonts'))) {
  const bytes = await readFile(path.join(dist, 'fonts', font));
  css = css.split(`/fonts/${font}`).join(`data:font/woff2;base64,${bytes.toString('base64')}`);
}

const js = await readFile(path.join(dist, 'assets', jsFile), 'utf8');

html = html.split(`<link rel="stylesheet" crossorigin href="/assets/${cssFile}">`).join(`<style>${css}</style>`);
html = html.split(`<script type="module" crossorigin src="/assets/${jsFile}"></script>`).join(`<script type="module">${js}</script>`);
html = html.split('<link rel="icon" href="/favicon.svg" type="image/svg+xml" />').join('');

if (/<script[^>]*src=/.test(html) || /<link[^>]*href="\/assets/.test(html)) {
  throw new Error('the page still loads a file from disk — it would not open offline');
}

await writeFile(outFile, html);
console.log(`${outFile}: ${(html.length / 1024 / 1024).toFixed(2)} MB`);
