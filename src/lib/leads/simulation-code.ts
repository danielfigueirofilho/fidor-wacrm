// Short simulation code: `FD-` plus 4 characters. The alphabet drops
// 0/O and 1/I so a lead can read the code aloud on WhatsApp.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Same alphabet as `simulationCode`. A new RegExp each call, so `/g` does not keep `lastIndex`. */
export function simulationCodePattern(flags = ''): RegExp {
  return new RegExp(`FD-[${ALPHABET}]{4}`, flags);
}

export function simulationCode(random: () => number = Math.random): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    const index = Math.floor(random() * ALPHABET.length);
    suffix += ALPHABET[index] ?? ALPHABET[0];
  }
  return `FD-${suffix}`;
}
