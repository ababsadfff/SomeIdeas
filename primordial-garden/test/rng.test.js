import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createRng, hashSeed } from '../src/rng.js';

describe('seeded PRNG', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(12345);
    const b = createRng(12345);
    const seqA = Array.from({ length: 12 }, () => a());
    const seqB = Array.from({ length: 12 }, () => b());
    assert.deepEqual(seqA, seqB);
  });

  it('diverges for different seeds', () => {
    const a = createRng(1);
    const b = createRng(2);
    assert.notEqual(a(), b());
  });

  it('restores internal state', () => {
    const rng = createRng(99);
    rng();
    rng();
    const state = rng.getState();
    const next = rng();
    rng.setState(state);
    assert.equal(rng(), next);
  });

  it('hashes strings into nonzero seeds', () => {
    assert.equal(hashSeed('garden'), hashSeed('garden'));
    assert.notEqual(hashSeed('garden'), hashSeed('oasis'));
    assert.ok(hashSeed('') > 0);
  });
});
