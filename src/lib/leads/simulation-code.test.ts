import { describe, expect, it } from 'vitest';
import { simulationCode } from './simulation-code';

// Spec alphabet: 4 characters, without 0/O and without 1/I.
const CODE = /^FD-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/;

describe('simulationCode', () => {
  it('builds FD- plus four unambiguous characters', () => {
    for (let step = 0; step < 32; step++) {
      expect(simulationCode(() => step / 32)).toMatch(CODE);
    }
  });
});
