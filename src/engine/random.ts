export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Marsaglia-Tsang gamma sampler; beta draws power Thompson Sampling's posterior. */
export function gammaSample(shape: number, random: () => number): number {
  if (shape < 1) {
    return gammaSample(shape + 1, random) * Math.pow(random(), 1 / shape);
  }
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const u1 = Math.max(random(), Number.EPSILON);
    const u2 = random();
    const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const candidate = 1 + c * normal;
    if (candidate <= 0) continue;
    const cube = candidate ** 3;
    const uniform = random();
    if (uniform < 1 - 0.0331 * normal ** 4 || Math.log(uniform) < 0.5 * normal ** 2 + d * (1 - cube + Math.log(cube))) {
      return d * cube;
    }
  }
}

export function betaSample(alpha: number, beta: number, random: () => number): number {
  const left = gammaSample(alpha, random);
  const right = gammaSample(beta, random);
  return left / (left + right);
}
