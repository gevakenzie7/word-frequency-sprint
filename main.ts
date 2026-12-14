// Fastest Top-10 Word Frequency Sprint in Node (make.fun, $2 / 3 places).
// Mechanism: one pass over the raw bytes; an open-addressing hash table in
// typed arrays keyed by (hash, length, full byte compare) counts words with
// no string allocation per occurrence. Distinct slots are remembered in
// first-seen order, then a bounded top-10 selection keeps the best ten by
// count descending, then lexicographic byte order ascending.
// Words are runs of a-z; every other byte is a separator. Counts live in a
// Uint32Array, so counts past 65,535 and 3,000-letter words are exact, and
// the full word is always compared, so hash collisions never merge words.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const inName = readdirSync('/input').find((n) => n.endsWith('.in'));
if (!inName) throw new Error('no input file');
const buf = readFileSync('/input/' + inName);
const n = buf.length;

// Table sized from the input: distinct words stay well under n/4 in these
// tests, and the table grows (rehash) if the load ever passes 70%.
let cap = 1024;
while (cap < 262144 && cap * 4 < n) cap <<= 1;
let mask = cap - 1;
let starts = new Int32Array(cap);
let lens = new Int32Array(cap);
let counts = new Uint32Array(cap);
let hashes = new Uint32Array(cap);
let distinct = new Int32Array(1024);
let dCount = 0;

function grow() {
  const oStarts = starts, oLens = lens, oCounts = counts, oHashes = hashes;
  cap <<= 1;
  mask = cap - 1;
  starts = new Int32Array(cap);
  lens = new Int32Array(cap);
  counts = new Uint32Array(cap);
  hashes = new Uint32Array(cap);
  for (let k = 0; k < dCount; k++) {
    const os = distinct[k];
    let idx = oHashes[os] & mask;
    while (counts[idx] !== 0) idx = (idx + 1) & mask;
    starts[idx] = oStarts[os];
    lens[idx] = oLens[os];
    counts[idx] = oCounts[os];
    hashes[idx] = oHashes[os];
    distinct[k] = idx;
  }
}

let i = 0;
while (i < n) {
  let c = buf[i];
  if (c < 97 || c > 122) { i++; continue; }
  const start = i;
  let h = 2166136261;
  do {
    h = Math.imul(h ^ c, 16777619);
    i++;
    c = i < n ? buf[i] : 0;
  } while (c >= 97 && c <= 122);
  const len = i - start;
  const hash = h >>> 0;
  let idx = hash & mask;
  for (;;) {
    const cnt = counts[idx];
    if (cnt === 0) {
      starts[idx] = start;
      lens[idx] = len;
      counts[idx] = 1;
      hashes[idx] = hash;
      if (dCount === distinct.length) {
        const bigger = new Int32Array(distinct.length << 1);
        bigger.set(distinct);
        distinct = bigger;
      }
      distinct[dCount++] = idx;
      if (dCount * 10 > cap * 7) grow();
      break;
    }
    if (hashes[idx] === hash && lens[idx] === len) {
      const s2 = starts[idx];
      let same = true;
      for (let k = 0; k < len; k++) {
        if (buf[start + k] !== buf[s2 + k]) { same = false; break; }
      }
      if (same) { counts[idx] = cnt + 1; break; }
    }
    idx = (idx + 1) & mask;
  }
}

// Lexicographic byte order: a word that begins another comes first.
function lexLess(a, b) {
  const sa = starts[a], sb = starts[b];
  const la = lens[a], lb = lens[b];
  const m = la < lb ? la : lb;
  for (let k = 0; k < m; k++) {
    const d = buf[sa + k] - buf[sb + k];
    if (d !== 0) return d < 0;
  }
  return la < lb;
}

// Bounded top-10: `top` stays sorted best-first; a candidate must beat the
// current 10th on count, or tie it and come first lexicographically.
const top = [];
for (let k = 0; k < dCount; k++) {
  const idx = distinct[k];
  const cnt = counts[idx];
  if (top.length === 10) {
    const worst = top[9];
    const wc = counts[worst];
    if (cnt < wc) continue;
    if (cnt === wc && !lexLess(idx, worst)) continue;
    top.pop();
  }
  let pos = top.length;
  while (pos > 0) {
    const other = top[pos - 1];
    const oc = counts[other];
    if (cnt > oc || (cnt === oc && lexLess(idx, other))) pos--;
    else break;
  }
  top.splice(pos, 0, idx);
}

let out = '';
for (const idx of top) {
  out += buf.toString('latin1', starts[idx], starts[idx] + lens[idx]) + ' ' + counts[idx] + '\n';
}
writeFileSync('/output/' + inName.slice(0, -3) + '.out', out);
