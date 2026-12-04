import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DataVersion } from '../js/core/DataVersion.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';
import { assessVersions } from '../js/core/Updater.js';
import { bumpVersion, compareVersions, isNewer, isValidVersion, parseVersion } from '../js/core/semver.js';
import { VERSION } from '../js/version.js';
import { readVersions, rootDir, writeVersion } from '../tools/versionFiles.mjs';

test('semver: parsing accepts valid versions only', () => {
  assert.deepEqual(parseVersion('1.2.3'), { major: 1, minor: 2, patch: 3, pre: [] });
  assert.deepEqual(parseVersion('1.0.0-rc.1+build.5').pre, ['rc', '1']);
  for (const bad of ['1.2', '1.2.3.4', '01.2.3', 'v1.2.3', '1.2.3-', '1.2.x', '', null, 5]) {
    assert.equal(isValidVersion(bad), false, `${bad} is not semver`);
  }
});

test('semver: precedence follows the spec', () => {
  const order = ['0.9.0', '0.10.0', '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '1.0.1', '1.1.0', '2.0.0'];
  for (let i = 0; i < order.length - 1; i += 1) {
    assert.equal(compareVersions(order[i], order[i + 1]), -1, `${order[i]} < ${order[i + 1]}`);
    assert.equal(compareVersions(order[i + 1], order[i]), 1);
  }
  assert.equal(compareVersions('1.0.0+a', '1.0.0+b'), 0, 'build metadata is ignored');
  assert.equal(compareVersions('0.10.0', '0.9.0'), 1, 'numeric, not text, comparison');
  assert.equal(isNewer('0.11.0', '0.10.9'), true);
  assert.throws(() => compareVersions('1.0', '1.0.0'), /Not a semantic version/);
});

test('semver: bumping', () => {
  assert.equal(bumpVersion('0.10.3', 'patch'), '0.10.4');
  assert.equal(bumpVersion('0.10.3', 'minor'), '0.11.0');
  assert.equal(bumpVersion('0.10.3', 'major'), '1.0.0');
  assert.equal(bumpVersion('1.2.3-rc.1', 'patch'), '1.2.4', 'drops the prerelease');
  assert.throws(() => bumpVersion('1.0.0', 'huge'), /Unknown bump/);
});

test('package.json, js/version.js and sw.js carry the same valid version', () => {
  const versions = readVersions();
  assert.deepEqual(versions, { package: VERSION, source: VERSION, worker: VERSION });
  assert.equal(isValidVersion(VERSION), true);
});

test('the version tooling writes all three files together', () => {
  const copy = mkdtempSync(join(tmpdir(), 'vk-version-'));
  for (const file of ['package.json', 'sw.js', 'js/version.js']) {
    cpSync(join(rootDir, file), join(copy, file), { recursive: true });
  }
  writeVersion('3.4.5', copy);
  assert.deepEqual(readVersions(copy), { package: '3.4.5', source: '3.4.5', worker: '3.4.5' });
  assert.match(readFileSync(join(copy, 'sw.js'), 'utf8'), /const VERSION = '3\.4\.5';/);
  assert.equal(readVersions().source, VERSION, 'the real files are untouched');
});

test('assessVersions: current, update available, reload needed', () => {
  const running = '0.10.0';
  assert.deepEqual(assessVersions({ running, active: '0.10.0' }), { status: 'current', available: null });
  assert.deepEqual(assessVersions({ running }), { status: 'current', available: null }, 'worker silent: no alarm');
  assert.deepEqual(assessVersions({ running, active: '0.10.0', waiting: '0.11.0' }), { status: 'available', available: '0.11.0' });
  assert.equal(assessVersions({ running, active: '0.10.0', waiting: '0.9.0' }).status, 'current', 'never offer an older version');
  assert.deepEqual(assessVersions({ running, active: '0.12.0' }), { status: 'reload', available: '0.12.0' }, 'page older than its cache');
  assert.equal(assessVersions({ running, active: '0.12.0', waiting: '0.13.0' }).status, 'reload', 'reload first, then the next update');
  assert.equal(assessVersions({ running, active: 'junk', waiting: 'junk' }).status, 'current', 'garbage is ignored');
});

test('data version: remembers the writer and warns when data is newer than the app', () => {
  const store = new JsonStore(new MemoryStorage());
  const run = (version) => {
    const data = new DataVersion(store, version);
    data.check();
    return data;
  };
  assert.equal(run('0.10.0').relation, 'first');
  assert.equal(store.read('vk.version'), '0.10.0');
  assert.equal(run('0.10.0').relation, 'same');
  const upgraded = run('0.11.0');
  assert.equal(upgraded.relation, 'upgraded');
  assert.equal(store.read('vk.version'), '0.11.0');
  const older = run('0.10.0');
  assert.equal(older.relation, 'downgraded');
  assert.equal(older.isNewerThanApp, true);
  assert.equal(older.previous, '0.11.0');
  assert.equal(store.read('vk.version'), '0.11.0', 'the stored version never moves backwards');
  store.write('vk.version', 'garbage');
  assert.equal(run('0.10.0').relation, 'first', 'an unreadable record counts as nothing stored');
});
