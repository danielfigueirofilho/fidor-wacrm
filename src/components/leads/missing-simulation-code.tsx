'use client';

import { useTranslations } from 'next-intl';

export function MissingSimulationCode({ code }: { code: string }) {
  const t = useTranslations('LeadSimulations');
  return (
    <section className="flex h-full items-center justify-center p-8">
      <p className="text-muted-foreground text-sm">
        {t('codeNotFound', { code })}
      </p>
    </section>
  );
}
