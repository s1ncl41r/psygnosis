// Seeded random streams. All gameplay randomness comes from here, never Math.random.
// sfc32 generator, seeded through splitmix32 so nearby seeds give unrelated streams.

function splitmix32(a) {
  return function next() {
    a = (a + 0x9e3779b9) | 0;
    let z = a;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    return (z ^ (z >>> 16)) >>> 0;
  };
}

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

export function makeRng(seed) {
  const seedNum = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  const mix = splitmix32(seedNum);
  let a = mix();
  let b = mix();
  let c = mix();
  let d = mix();

  function nextU32() {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  }

  return {
    seed: seedNum,
    // Float in [0, 1).
    next() {
      return nextU32() / 4294967296;
    },
    // Integer in [0, n).
    int(n) {
      return Math.floor((nextU32() / 4294967296) * n);
    },
    // Float in [lo, hi).
    range(lo, hi) {
      return lo + (nextU32() / 4294967296) * (hi - lo);
    },
    // An independent named stream, so adding a new user of randomness doesn't shift the others.
    fork(name) {
      return makeRng((seedNum ^ hashString(name)) >>> 0);
    },
  };
}
