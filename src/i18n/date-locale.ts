import { enUS, es, ko, ptBR } from 'date-fns/locale';
import type { Locale } from 'date-fns';

const dateLocales: Record<string, Locale> = { en: enUS, pt: ptBR, es, ko };

/** Intl locale tags. Not the date-fns objects above. */
export const INTL_LOCALE_BY_APP: Record<string, string> = {
  en: 'en-US',
  pt: 'pt-BR',
  es: 'es',
  ko: 'ko-KR',
};

/** Match date-fns labels to the app catalogue, including Brazilian Portuguese. */
export function getDateLocale(locale: string): Locale {
  return dateLocales[locale] ?? enUS;
}
