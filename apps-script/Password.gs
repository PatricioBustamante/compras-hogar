/**
 * Password hashing: PBKDF2-HMAC-SHA256, written here because Apps Script has no built-in version and calling
 * Utilities once per round would be far too slow. tools/test.js compares it with the one in Node.js.
 */

// OWASP's minimum for this algorithm. Each password keeps its own number, so raising it does not break the old ones.
const HASH_ROUNDS = 600000;

const SHA256_START = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
const SHA256_K = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

/** Returns "pbkdf2-sha256$rounds$salt$hash", the only form in which a password is stored. */
function hashPassword_(password, salt, rounds) {
  return ['pbkdf2-sha256', rounds, salt, pbkdf2_(password.normalize('NFKC'), salt, rounds)].join('$');
}

function passwordMatches_(password, stored) {
  const parts = String(stored).split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2-sha256' || !(Number(parts[1]) > 0)) return false;
  const hash = hashPassword_(password, parts[2], Number(parts[1]));
  // Always compares every character, so the time taken says nothing about how many are right.
  let difference = hash.length ^ stored.length;
  for (let i = 0; i < hash.length; i++) difference |= hash.charCodeAt(i) ^ stored.charCodeAt(i);
  return difference === 0;
}

function sha256_(text) {
  return hex_(digest_(SHA256_START, bytes_(text), 0));
}

/** One block of 32 bytes, in hexadecimal. */
function pbkdf2_(password, salt, rounds) {
  let key = bytes_(password);
  if (key.length > 64) key = wordBytes_(digest_(SHA256_START, key, 0));
  const pad = function (value) {
    const block = new Int32Array(16);
    for (let i = 0; i < 64; i++) block[i >> 2] |= ((key[i] || 0) ^ value) << (24 - 8 * (i % 4));
    const state = new Int32Array(SHA256_START);
    compress_(state, block);
    return state;
  };
  const inner = pad(0x36);
  const outer = pad(0x5c);

  // Every round hashes 32 bytes after a 64-byte key, so the rest of the block never changes.
  const block = new Int32Array(16);
  block[8] = 0x80000000;
  block[15] = 96 * 8;
  const state = new Int32Array(8);
  const outerHash = function (words) {
    block.set(words);
    state.set(outer);
    compress_(state, block);
  };
  outerHash(digest_(inner, bytes_(salt).concat([0, 0, 0, 1]), 64));
  const result = new Int32Array(state);
  for (let round = 1; round < rounds; round++) {
    block.set(state);
    state.set(inner);
    compress_(state, block);
    outerHash(state);
    for (let i = 0; i < 8; i++) result[i] ^= state[i];
  }
  return hex_(result);
}

/** Hashes the bytes that follow the ones already included in "start". */
function digest_(start, bytes, already) {
  const state = new Int32Array(start);
  const words = new Int32Array(Math.ceil((bytes.length + 9) / 64) * 16);
  bytes.concat([0x80]).forEach(function (byte, i) { words[i >> 2] |= byte << (24 - 8 * (i % 4)); });
  words[words.length - 1] = (already + bytes.length) * 8;
  for (let i = 0; i < words.length; i += 16) compress_(state, words.subarray(i, i + 16));
  return state;
}

const SHA256_W = new Int32Array(64);

function compress_(state, block) {
  const w = SHA256_W;
  const k = SHA256_K;
  for (let i = 0; i < 16; i++) w[i] = block[i];
  for (let i = 16; i < 64; i++) {
    const x = w[i - 15];
    const y = w[i - 2];
    w[i] = w[i - 16] + w[i - 7]
      + ((x >>> 7 | x << 25) ^ (x >>> 18 | x << 14) ^ x >>> 3)
      + ((y >>> 17 | y << 15) ^ (y >>> 19 | y << 13) ^ y >>> 10) | 0;
  }
  let a = state[0], b = state[1], c = state[2], d = state[3], e = state[4], f = state[5], g = state[6], h = state[7];
  for (let i = 0; i < 64; i++) {
    const t1 = h + ((e >>> 6 | e << 26) ^ (e >>> 11 | e << 21) ^ (e >>> 25 | e << 7)) + (e & f ^ ~e & g) + k[i] + w[i] | 0;
    const t2 = ((a >>> 2 | a << 30) ^ (a >>> 13 | a << 19) ^ (a >>> 22 | a << 10)) + (a & b ^ a & c ^ b & c) | 0;
    h = g; g = f; f = e; e = d + t1 | 0; d = c; c = b; b = a; a = t1 + t2 | 0;
  }
  state[0] += a; state[1] += b; state[2] += c; state[3] += d; state[4] += e; state[5] += f; state[6] += g; state[7] += h;
}

/** Text as UTF-8 bytes. Apps Script has no TextEncoder. */
function bytes_(text) {
  return Array.from(unescape(encodeURIComponent(text)), function (c) { return c.charCodeAt(0); });
}

function wordBytes_(words) {
  return [].concat.apply([], Array.from(words, function (word) { return [word >>> 24, word >>> 16 & 255, word >>> 8 & 255, word & 255]; }));
}

function hex_(words) {
  return Array.from(words, function (word) { return (word >>> 0).toString(16).padStart(8, '0'); }).join('');
}
