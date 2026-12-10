/**
 * Minimal QR Code encoder (ISO 18004): byte mode, error correction level L,
 * versions 1-40, automatic mask choice. No dependencies, works offline.
 * `QrCode.encode(text)` returns a square matrix of booleans (true = dark).
 */

// Data codewords at level L, and error-correction codewords per block, for versions 1..40.
const DATA_L = [
  19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795, 861, 932, 1006, 1094, 1174, 1276, 1370,
  1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306, 2434, 2566, 2702, 2812, 2956,
];
const EC_L = [
  7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30,
  30, 30, 30, 30, 30, 30, 30,
];

const utf8 = (text) => [...new TextEncoder().encode(text)];

/** Alignment pattern centres for a version. */
function alignmentCentres(version) {
  if (version === 1) return [];
  const count = Math.floor(version / 7) + 2;
  const size = version * 4 + 17;
  const step = version === 32 ? 26 : Math.ceil((size - 13) / (count * 2 - 2)) * 2;
  const centres = [6];
  for (let pos = size - 7; centres.length < count; pos -= step) centres.splice(1, 0, pos);
  return centres;
}

/** Total modules usable for codewords (data + error correction) in a version. */
function totalCodewords(version) {
  let modules = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const n = Math.floor(version / 7) + 2;
    modules -= (25 * n - 10) * n - 55;
    if (version >= 7) modules -= 36;
  }
  return Math.floor(modules / 8);
}

// Reed-Solomon over GF(256), polynomial 0x11d.
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 0x100) x ^= 0x11d;
}
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function generator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    poly.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= mul(c, EXP[i]);
    });
    poly = next;
  }
  return poly;
}

function remainder(data, degree) {
  const gen = generator(degree);
  const out = new Array(degree).fill(0);
  for (const byte of data) {
    const factor = byte ^ out.shift();
    out.push(0);
    if (factor) gen.slice(1).forEach((c, i) => (out[i] ^= mul(c, factor)));
  }
  return out;
}

function bchFormat(data) {
  let rem = data;
  for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  return ((data << 10) | rem) ^ 0x5412;
}

function bchVersion(version) {
  let rem = version;
  for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
  return (version << 12) | rem;
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

export class QrCode {
  /** The most bytes a code can hold. */
  static get maxBytes() {
    return DATA_L[39] - 3;
  }

  static fits(text) {
    return utf8(text).length <= QrCode.maxBytes && QrCode.#versionFor(utf8(text).length) !== 0;
  }

  static #versionFor(length) {
    for (let v = 1; v <= 40; v += 1) {
      const countBits = v < 10 ? 8 : 16;
      if (4 + countBits + length * 8 <= DATA_L[v - 1] * 8) return v;
    }
    return 0;
  }

  /** @returns {boolean[][]} rows of modules, true = dark. Throws when the text is too long. */
  static encode(text) {
    const bytes = utf8(text);
    const version = QrCode.#versionFor(bytes.length);
    if (!version) throw new RangeError('Too much data for one QR code');
    const size = version * 4 + 17;

    // 1. data bits
    const bits = [];
    const push = (value, length) => {
      for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
    };
    push(0b0100, 4);
    push(bytes.length, version < 10 ? 8 : 16);
    bytes.forEach((b) => push(b, 8));
    const capacity = DATA_L[version - 1] * 8;
    push(0, Math.min(4, capacity - bits.length));
    while (bits.length % 8) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
    for (let pad = 0xec; data.length < DATA_L[version - 1]; pad ^= 0xec ^ 0x11) data.push(pad);

    // 2. blocks and error correction
    const total = totalCodewords(version);
    const ecLen = EC_L[version - 1];
    const blockCount = (total - DATA_L[version - 1]) / ecLen;
    const short = Math.floor(total / blockCount);
    const longCount = total % blockCount;
    const blocks = [];
    let at = 0;
    for (let b = 0; b < blockCount; b += 1) {
      const dataLen = short - ecLen + (b >= blockCount - longCount ? 1 : 0);
      const chunk = data.slice(at, at + dataLen);
      at += dataLen;
      blocks.push({ chunk, ec: remainder(chunk, ecLen) });
    }
    const codewords = [];
    const longest = Math.max(...blocks.map((b) => b.chunk.length));
    for (let i = 0; i < longest; i += 1) blocks.forEach((b) => i < b.chunk.length && codewords.push(b.chunk[i]));
    for (let i = 0; i < ecLen; i += 1) blocks.forEach((b) => codewords.push(b.ec[i]));
    const stream = [];
    codewords.forEach((cw) => {
      for (let i = 7; i >= 0; i -= 1) stream.push((cw >>> i) & 1);
    });

    // 3. function patterns
    const grid = Array.from({ length: size }, () => new Array(size).fill(false));
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false));
    const set = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark;
      reserved[r][c] = true;
    };
    const finder = (top, left) => {
      for (let r = -1; r <= 7; r += 1) {
        for (let c = -1; c <= 7; c += 1) {
          const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
          set(top + r, left + c, r >= 0 && r <= 6 && c >= 0 && c <= 6 && ring !== 2);
        }
      }
    };
    finder(0, 0);
    finder(0, size - 7);
    finder(size - 7, 0);
    for (let i = 8; i < size - 8; i += 1) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    const centres = alignmentCentres(version);
    centres.forEach((cr, i) =>
      centres.forEach((cc, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === centres.length - 1) || (i === centres.length - 1 && j === 0)) return;
        for (let r = -2; r <= 2; r += 1) for (let c = -2; c <= 2; c += 1) set(cr + r, cc + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
      }),
    );
    set(size - 8, 8, true); // the dark module
    const formatAreas = () => {
      for (let i = 0; i < 9; i += 1) {
        reserved[8][i] = true;
        reserved[i][8] = true;
      }
      for (let i = 0; i < 8; i += 1) {
        reserved[8][size - 1 - i] = true;
        reserved[size - 1 - i][8] = true;
      }
    };
    formatAreas();
    if (version >= 7) {
      const info = bchVersion(version);
      for (let i = 0; i < 18; i += 1) {
        const dark = ((info >>> i) & 1) === 1;
        set(Math.floor(i / 3), size - 11 + (i % 3), dark);
        set(size - 11 + (i % 3), Math.floor(i / 3), dark);
      }
    }

    // 4. place data, zig-zag from the bottom right
    const cells = [];
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
      if (col === 6) col -= 1;
      for (let i = 0; i < size; i += 1) {
        const r = upward ? size - 1 - i : i;
        for (const c of [col, col - 1]) if (!reserved[r][c]) cells.push([r, c]);
      }
      upward = !upward;
    }
    cells.forEach(([r, c], i) => {
      grid[r][c] = stream[i] === 1;
    });

    // 5. choose the mask with the lowest penalty
    const withMask = (m) => {
      const out = grid.map((row) => row.slice());
      cells.forEach(([r, c]) => {
        if (MASKS[m](r, c)) out[r][c] = !out[r][c];
      });
      const format = bchFormat((0b01 << 3) | m); // level L = 01
      for (let i = 0; i < 15; i += 1) {
        const dark = ((format >>> i) & 1) === 1;
        // first copy around the top-left finder
        if (i < 6) out[i][8] = dark;
        else if (i < 8) out[i + 1][8] = dark;
        else if (i === 8) out[8][7] = dark;
        else out[8][14 - i] = dark;
        // second copy split between the other two finders
        if (i < 8) out[8][size - 1 - i] = dark;
        else out[size - 15 + i][8] = dark;
      }
      return out;
    };
    let best = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m += 1) {
      const candidate = withMask(m);
      const score = QrCode.#penalty(candidate);
      if (score < bestScore) {
        best = candidate;
        bestScore = score;
      }
    }
    return best;
  }

  static #penalty(g) {
    const n = g.length;
    let score = 0;
    const runs = (line) => {
      let s = 0;
      let run = 1;
      for (let i = 1; i < n; i += 1) {
        if (line[i] === line[i - 1]) {
          run += 1;
          if (run === 5) s += 3;
          else if (run > 5) s += 1;
        } else run = 1;
      }
      return s;
    };
    for (let i = 0; i < n; i += 1) {
      score += runs(g[i]);
      score += runs(g.map((row) => row[i]));
    }
    for (let r = 0; r < n - 1; r += 1) {
      for (let c = 0; c < n - 1; c += 1) {
        if (g[r][c] === g[r][c + 1] && g[r][c] === g[r + 1][c] && g[r][c] === g[r + 1][c + 1]) score += 3;
      }
    }
    const pattern = [true, false, true, true, true, false, true, false, false, false, false];
    const matches = (get) => {
      let count = 0;
      for (let i = 0; i + 11 <= n; i += 1) {
        const forward = pattern.every((v, k) => get(i + k) === v);
        const backward = pattern.every((v, k) => get(i + 10 - k) === v);
        if (forward) count += 1;
        if (backward) count += 1;
      }
      return count;
    };
    for (let i = 0; i < n; i += 1) {
      score += 40 * matches((k) => g[i][k]);
      score += 40 * matches((k) => g[k][i]);
    }
    const dark = g.flat().filter(Boolean).length;
    score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return score;
  }
}
