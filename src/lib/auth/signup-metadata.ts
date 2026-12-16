// The signup form sends this object as auth metadata. Migration 077
// reads `invite_token`, hashes it, and strips the key before the
// auth.users row is stored.

export function signupUserMetadata(fullName: string, inviteToken: string) {
  return {
    full_name: fullName,
    invite_token: inviteToken,
  };
}
