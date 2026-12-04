/**
 * package.json, js/version.js and sw.js must carry the same, valid semantic version.
 * Run: npm run check:version
 */
import { isValidVersion } from '../js/core/semver.js';
import { readVersions } from './versionFiles.mjs';

const versions = readVersions();
const values = Object.values(versions);
const same = values.every((v) => v === values[0]);
const valid = values.every(isValidVersion);

console.log(`${same && valid ? '✓' : '✗'} version: ${JSON.stringify(versions)}`);
if (!valid) console.error('  not a valid semantic version (MAJOR.MINOR.PATCH)');
if (!same) console.error('  the three files disagree: run `npm run bump -- <version>`');
process.exit(same && valid ? 0 : 1);
