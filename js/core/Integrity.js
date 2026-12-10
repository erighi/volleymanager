/**
 * Detects changes made to a saved file outside the app, and (with a passphrase) who made them.
 *
 *   checksum   SHA-256 of the file's content, always written. Catches accidental and hand edits.
 *   signature  HMAC-SHA-256 keyed from a passphrase the organiser types in (PBKDF2). Optional, but
 *              once a passphrase is set the device refuses unsigned, re-checksummed or wrongly signed
 *              files, so someone with access to the Drive folder cannot fix up a checksum. The
 *              passphrase is never written into a file or the app's code; it stays on each device.
 *
 * The block is stored in the file as `integrity: { alg, sha256, hmac? }` and covers every other field.
 * Uses the browser's Web Crypto (needs https or localhost).
 */
const SALT = new TextEncoder().encode('volley-keeper-integrity-v1');
const ITERATIONS = 150_000;
const MIN_PASSPHRASE = 8;

/** JSON with sorted keys, so the same data always gives the same text. */
export function canonical(value) {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v === undefined ? null : v)).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .filter((k) => value[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

const hex = (buffer) => [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, '0')).join('');
const bytes = (text) => new TextEncoder().encode(text);

export async function sha256Hex(text) {
  return hex(await crypto.subtle.digest('SHA-256', bytes(text)));
}

async function deriveKey(passphrase) {
  const base = await crypto.subtle.importKey('raw', bytes(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: SALT, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'HMAC', hash: 'SHA-256', length: 256 }, false, ['sign']);
}

/** What was found when a file was checked. */
export const STATUS = {
  VERIFIED: 'verified', // checksum matches (and the signature, if the file has one)
  LEGACY: 'legacy', // an older file with no integrity block
  MODIFIED: 'modified', // the content no longer matches its checksum
  UNSIGNED: 'unsigned', // this device uses a passphrase but the file carries no signature
  NEEDS_PASSPHRASE: 'needs-passphrase', // signed, but this device has no passphrase
  BAD_SIGNATURE: 'bad-signature', // wrong passphrase, or a forged or edited file
};

export class Integrity {
  #key = null;
  #keyFor = null;

  constructor({ store, key = 'vk.integrity' }) {
    this.store = store;
    this.key = key;
  }

  get passphrase() {
    return this.store.read(this.key, null)?.passphrase ?? '';
  }

  get hasPassphrase() {
    return Boolean(this.passphrase);
  }

  setPassphrase(passphrase) {
    const value = String(passphrase ?? '');
    if (value.length < MIN_PASSPHRASE) throw new RangeError(`Use at least ${MIN_PASSPHRASE} characters.`);
    this.store.write(this.key, { passphrase: value });
    this.#key = null;
  }

  clearPassphrase() {
    this.store.write(this.key, {});
    this.#key = null;
  }

  async #hmacKey() {
    const passphrase = this.passphrase;
    if (!passphrase) return null;
    if (!this.#key || this.#keyFor !== passphrase) {
      this.#key = await deriveKey(passphrase);
      this.#keyFor = passphrase;
    }
    return this.#key;
  }

  /** The document with an `integrity` block added (replacing any old one). */
  async seal(doc) {
    const { integrity: _old, ...body } = doc;
    const text = canonical(body);
    const integrity = { alg: 'sha256', sha256: await sha256Hex(text) };
    const key = await this.#hmacKey();
    if (key) integrity.hmac = hex(await crypto.subtle.sign('HMAC', key, bytes(text)));
    return { ...body, integrity };
  }

  /** @returns {Promise<string>} one of STATUS */
  async verify(doc) {
    const { integrity, ...body } = doc ?? {};
    if (!integrity) return this.hasPassphrase ? STATUS.UNSIGNED : STATUS.LEGACY;
    const text = canonical(body);
    if (integrity.sha256 !== (await sha256Hex(text))) return STATUS.MODIFIED;
    if (integrity.hmac) {
      const key = await this.#hmacKey();
      if (!key) return STATUS.NEEDS_PASSPHRASE;
      const expected = hex(await crypto.subtle.sign('HMAC', key, bytes(text)));
      return expected === integrity.hmac ? STATUS.VERIFIED : STATUS.BAD_SIGNATURE;
    }
    return this.hasPassphrase ? STATUS.UNSIGNED : STATUS.VERIFIED;
  }

  /**
   * What to do with a file that has this status:
   *   accept  go ahead
   *   warn    tell the person and let them import anyway (no passphrase on this device, so no promise was made)
   *   refuse  do not import
   */
  verdict(status) {
    if (status === STATUS.VERIFIED) return 'accept';
    if (this.hasPassphrase) return 'refuse';
    return status === STATUS.LEGACY || status === STATUS.MODIFIED ? 'warn' : 'refuse';
  }

  /** A sentence for the person. */
  static describe(status) {
    switch (status) {
      case STATUS.VERIFIED:
        return 'The file is intact.';
      case STATUS.LEGACY:
        return 'This file has no checksum (it was saved by an older version), so it cannot be checked.';
      case STATUS.MODIFIED:
        return 'This file was changed after it was saved (outside the app).';
      case STATUS.UNSIGNED:
        return 'This device signs its files with a passphrase, but this file is not signed.';
      case STATUS.NEEDS_PASSPHRASE:
        return 'This file is signed with a passphrase. Enter the same passphrase in Settings first.';
      case STATUS.BAD_SIGNATURE:
        return 'The signature does not match: the passphrase is different, or the file was edited.';
      default:
        return 'The file could not be checked.';
    }
  }
}
