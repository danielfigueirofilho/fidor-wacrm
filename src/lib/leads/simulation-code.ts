// Short simulation code: `FD-` plus 4 characters. The alphabet drops
// 0/O and 1/I so a lead can read the code aloud on WhatsApp.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Same alphabet as `simulationCode`. A new RegExp each call, so `/g` does not keep `lastIndex`. */
export function simulationCodePattern(flags = ''): RegExp {
  return new RegExp(`FD-[${ALPHABET}]{4}`, flags);
}

/**
 * A `/leads/{code}` param can still contain percent-encoding.
 * A malformed escape is kept as typed, so the not-found screen can show it.
 */
export function simulationCodeFromRouteParam(param: string): string {
  try {
    return decodeURIComponent(param).trim();
  } catch {
    return param.trim();
  }
}

export function simulationCode(random: () => number = Math.random): string {
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    const index = Math.floor(random() * ALPHABET.length);
    suffix += ALPHABET[index] ?? ALPHABET[0];
  }
  return `FD-${suffix}`;
}
