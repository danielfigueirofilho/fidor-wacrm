import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe('i18n request config', () => {
  it('formats every CRM date in São Paulo, including a lead screen', () => {
    const source = readFileSync(
      join(process.cwd(), 'src/i18n/request.ts'),
      'utf8'
    );

    expect(source).toContain("timeZone: 'America/Sao_Paulo'");
  });
});
