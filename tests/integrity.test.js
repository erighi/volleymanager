import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Integrity, STATUS, canonical } from '../js/core/Integrity.js';
import { JsonStore, MemoryStorage } from '../js/core/Storage.js';

const make = (passphrase = null) => {
  const integrity = new Integrity({ store: new JsonStore(new MemoryStorage()) });
  if (passphrase) integrity.setPassphrase(passphrase);
  return integrity;
};
const doc = () => ({ format: 'x', data: { b: 2, a: [1, { z: 1, y: 'é' }], n: null } });
const roundTrip = (d) => JSON.parse(JSON.stringify(d));

test('canonical text ignores key order', () => {
  assert.equal(canonical({ b: 1, a: { d: 1, c: 2 } }), canonical({ a: { c: 2, d: 1 }, b: 1 }));
});

test('a sealed file verifies after it has been written and read back', async () => {
  const i = make();
  assert.equal(await i.verify(roundTrip(await i.seal(doc()))), STATUS.VERIFIED);
});

test('any hand edit is caught by the checksum', async () => {
  const i = make();
  const sealed = roundTrip(await i.seal(doc()));
  sealed.data.a[1].z = 2;
  assert.equal(await i.verify(sealed), STATUS.MODIFIED);
  assert.equal(i.verdict(STATUS.MODIFIED), 'warn');
});

test('files from before checksums are legacy, and can be imported with a warning', async () => {
  const i = make();
  assert.equal(await i.verify(doc()), STATUS.LEGACY);
  assert.equal(i.verdict(STATUS.LEGACY), 'warn');
});

test('with a passphrase, files are signed and verify on a device with the same passphrase', async () => {
  const a = make('correct horse battery');
  const sealed = roundTrip(await a.seal(doc()));
  assert.ok(sealed.integrity.hmac);
  assert.equal(await make('correct horse battery').verify(sealed), STATUS.VERIFIED);
});

test('a wrong passphrase, or none, is refused', async () => {
  const sealed = roundTrip(await make('correct horse battery').seal(doc()));
  const wrong = make('another passphrase');
  assert.equal(await wrong.verify(sealed), STATUS.BAD_SIGNATURE);
  assert.equal(wrong.verdict(STATUS.BAD_SIGNATURE), 'refuse');
  const none = make();
  assert.equal(await none.verify(sealed), STATUS.NEEDS_PASSPHRASE);
  assert.equal(none.verdict(STATUS.NEEDS_PASSPHRASE), 'refuse');
});

test('someone with Drive access cannot fix up the checksum', async () => {
  const i = make('correct horse battery');
  const sealed = roundTrip(await i.seal(doc()));
  // edit the content and recompute the checksum, as a person without the passphrase could
  const forged = roundTrip(sealed);
  forged.data.n = 'hacked';
  const { integrity: _ignored, ...body } = forged;
  const bare = await make().seal(body); // checksum only
  assert.equal(await i.verify(bare), STATUS.UNSIGNED);
  assert.equal(i.verdict(STATUS.UNSIGNED), 'refuse');
  // keep the old signature with the new checksum
  const keepSig = roundTrip(bare);
  keepSig.integrity.hmac = sealed.integrity.hmac;
  assert.equal(await i.verify(keepSig), STATUS.BAD_SIGNATURE);
  // legacy files are refused once a passphrase is set
  assert.equal(await i.verify(doc()), STATUS.UNSIGNED);
});

test('passphrases need to be long enough, and can be removed', async () => {
  const i = make();
  assert.throws(() => i.setPassphrase('short'), RangeError);
  i.setPassphrase('long enough pass');
  assert.equal(i.hasPassphrase, true);
  i.clearPassphrase();
  assert.equal(i.hasPassphrase, false);
});
