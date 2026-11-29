// SEEDFALL — small seeded RNG (xorshift32) shared by generation and staging.

export function makeRandom(seed = 1) {
  let s = seed >>> 0 || 1;
  return function random() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export function randomInt(random, min, max) {
  return min + Math.floor(random() * (max - min + 1));
}
