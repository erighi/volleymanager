/**
 * Semantic Versioning 2.0.0: MAJOR.MINOR.PATCH[-prerelease][+build].
 * Only what the app needs: parse, validate, compare.
 */
const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

/** { major, minor, patch, pre: string[] } or null when the text is not a valid version. */
export function parseVersion(text) {
  const match = typeof text === 'string' ? SEMVER.exec(text.trim()) : null;
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    pre: match[4] ? match[4].split('.') : [],
  };
}

export const isValidVersion = (text) => parseVersion(text) !== null;

const compareIdentifiers = (a, b) => {
  const numeric = (x) => /^\d+$/.test(x);
  if (numeric(a) && numeric(b)) return Math.sign(Number(a) - Number(b));
  if (numeric(a)) return -1; // numbers rank below words
  if (numeric(b)) return 1;
  return a < b ? -1 : a > b ? 1 : 0;
};

/** -1, 0 or 1 by semver precedence (build metadata is ignored; a prerelease ranks below its release). */
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new TypeError(`Not a semantic version: ${!x ? a : b}`);
  for (const part of ['major', 'minor', 'patch']) {
    if (x[part] !== y[part]) return x[part] < y[part] ? -1 : 1;
  }
  if (!x.pre.length || !y.pre.length) return Math.sign(y.pre.length - x.pre.length);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i += 1) {
    if (x.pre[i] === undefined) return -1;
    if (y.pre[i] === undefined) return 1;
    const result = compareIdentifiers(x.pre[i], y.pre[i]);
    if (result) return result;
  }
  return 0;
}

export const isNewer = (candidate, than) => compareVersions(candidate, than) > 0;

/** Next version for `kind` = 'major' | 'minor' | 'patch'. Drops any prerelease. */
export function bumpVersion(text, kind) {
  const v = parseVersion(text);
  if (!v) throw new TypeError(`Not a semantic version: ${text}`);
  if (kind === 'major') return `${v.major + 1}.0.0`;
  if (kind === 'minor') return `${v.major}.${v.minor + 1}.0`;
  if (kind === 'patch') return `${v.major}.${v.minor}.${v.patch + 1}`;
  throw new TypeError(`Unknown bump "${kind}" (use major, minor or patch)`);
}
