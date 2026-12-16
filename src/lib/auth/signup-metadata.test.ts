import { describe, expect, it } from 'vitest';
import { signupUserMetadata } from './signup-metadata';

describe('signupUserMetadata', () => {
  it('sends the plaintext token the database hashes', () => {
    expect(signupUserMetadata('Convidada', 'invite-token-abc')).toEqual({
      full_name: 'Convidada',
      invite_token: 'invite-token-abc',
    });
  });
});
