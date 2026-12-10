/**
 * The version of the app that is running, in Semantic Versioning (https://semver.org).
 * Single source of truth in the browser. package.json and sw.js carry the same
 * number; `npm run bump` changes all three and `npm test` fails if they differ.
 */
export const VERSION = '0.103.1';
