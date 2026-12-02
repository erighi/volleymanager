/**
 * Guards the atomic CSS contract:
 *   1. every class used in JS markup is defined in css/*.css
 *   2. every class defined in css/*.css is used somewhere (no dead styles)
 *   3. every file the service worker precaches exists
 * Run: npm run check:css
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const walk = (dir, ext) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, ext) : path.endsWith(ext) ? [path] : [];
  });

// ---- defined classes -------------------------------------------------------
const defined = new Set();
for (const file of walk(join(root, 'css'), '.css')) {
  const css = readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@import[^;]*;/g, '');
  for (const m of css.matchAll(/\.([a-zA-Z][\w-]*)/g)) defined.add(m[1]);
}

// ---- used classes ----------------------------------------------------------
const used = new Set();
const classProp = /class:\s*(`[^`]*`|'[^']*'|"[^"]*")/g;
const cxCall = /cx\(([^)]*(?:\([^)]*\)[^)]*)*)\)/g;
for (const file of walk(join(root, 'js'), '.js')) {
  const src = readFileSync(file, 'utf8');
  const chunks = [];
  for (const m of src.matchAll(classProp)) chunks.push(m[1]);
  for (const m of src.matchAll(cxCall)) chunks.push(m[1]);
  for (let chunk of chunks) {
    chunk = chunk.replace(/(?:===|!==)\s*(['"`])(?:(?!\1).)*\1/g, ''); // comparisons, not classes
    // pull quoted fragments, then split into tokens; ignore ${...} interpolations
    for (const frag of chunk.matchAll(/(['"`])((?:(?!\1).)*)\1/g)) {
      const text = frag[2].replace(/\$\{[^}]*\}/g, ' ');
      for (const token of text.split(/\s+/)) if (/^[a-z][\w-]*[a-z0-9]$/i.test(token)) used.add(token);
    }
  }
}
// Classes assembled at runtime, e.g. `side-${side}`: a template ending in `prefix-${...}`
// counts every defined class with that prefix as used.
const prefixes = new Set();
for (const file of walk(join(root, 'js'), '.js')) {
  for (const m of readFileSync(file, 'utf8').matchAll(/([a-z][a-z0-9]*-)\$\{/g)) prefixes.add(m[1]);
}
for (const c of defined) if ([...prefixes].some((p) => c.startsWith(p))) used.add(c);

// ---- class state flags toggled in JS, matched by css modifiers --------------
const missing = [...used].filter((c) => !defined.has(c)).sort();
const unused = [...defined].filter((c) => !used.has(c)).sort();

// ---- service worker precache -------------------------------------------------
const sw = readFileSync(join(root, 'sw.js'), 'utf8');
const assets = [...sw.matchAll(/^\s+'([^']+)',?$/gm)].map((m) => m[1]).filter((p) => p !== './');
const absent = assets.filter((p) => !existsSync(join(root, p)));
const precached = new Set(assets);
const unlisted = walk(join(root, 'js'), '.js')
  .concat(walk(join(root, 'css'), '.css'))
  .map((p) => p.slice(root.length))
  .filter((p) => !precached.has(p));

const report = (label, list) =>
  console.log(`${list.length ? '✗' : '✓'} ${label}${list.length ? `:\n    ${list.join('\n    ')}` : ''}`);

report('classes used in JS but not defined in CSS', missing);
report('classes defined in CSS but never used', unused);
report('service-worker assets missing on disk', absent);
report('source files not precached by the service worker', unlisted);

process.exit(missing.length || unused.length || absent.length || unlisted.length ? 1 : 0);
