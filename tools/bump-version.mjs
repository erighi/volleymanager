/**
 * Change the app version everywhere at once.
 *   npm run bump -- patch        0.10.0 -> 0.10.1   fixes, no behaviour change
 *   npm run bump -- minor        0.10.0 -> 0.11.0   new features, data stays readable
 *   npm run bump -- major        0.10.0 -> 1.0.0    changes that can break saved data
 *   npm run bump -- 1.2.3        set an exact version
 */
import { bumpVersion, isValidVersion } from '../js/core/semver.js';
import { readVersions, writeVersion } from './versionFiles.mjs';

const [arg] = process.argv.slice(2);
const current = readVersions().source;
let next;
try {
  next = isValidVersion(arg) ? arg : bumpVersion(current, arg);
} catch (error) {
  console.error(`${error.message}\nUsage: npm run bump -- <major|minor|patch|x.y.z>`);
  process.exit(1);
}
writeVersion(next);
console.log(`${current} -> ${next}  (package.json, js/version.js, sw.js)`);
