/** The three places the app version lives, and how to read and write them together. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const FILES = {
  package: { path: 'package.json', pattern: /("version"\s*:\s*")([^"]+)(")/ },
  source: { path: 'js/version.js', pattern: /(export const VERSION = ')([^']+)(')/ },
  worker: { path: 'sw.js', pattern: /(const VERSION = ')([^']+)(')/ },
};

export const rootDir = new URL('..', import.meta.url).pathname;

/** { package, source, worker } -> the version text found in each file. */
export function readVersions(root = rootDir) {
  const found = {};
  for (const [name, { path, pattern }] of Object.entries(FILES)) {
    const match = pattern.exec(readFileSync(join(root, path), 'utf8'));
    if (!match) throw new Error(`No version found in ${path}`);
    found[name] = match[2];
  }
  return found;
}

export function writeVersion(version, root = rootDir) {
  for (const { path, pattern } of Object.values(FILES)) {
    const file = join(root, path);
    writeFileSync(file, readFileSync(file, 'utf8').replace(pattern, `$1${version}$3`));
  }
}
