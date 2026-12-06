/**
 * App text in the chosen language (Settings → Language, or BM | EN on Home).
 *
 * Text is written in English in the code and wrapped in t('…'); MS maps each
 * English string to Bahasa Melayu. Anything missing from MS shows in English
 * rather than blank. Values go in braces: t('{n} stores nearby', { n: 3 }).
 * Use separate strings for singular and plural English ("{n} store" / "{n} stores");
 * Malay uses one form.
 */
import { useCallback } from 'react';
import { useLanguage } from '../context/LanguageContext';
import { getPrefs, Language } from '../utils/prefs';
import { MS, MS_PATTERNS } from './ms';

export type Vars = Record<string, string | number | null | undefined>;

function toMalay(text: string): string {
  const exact = MS[text];
  if (exact != null) return exact;
  for (const [re, out] of MS_PATTERNS) if (re.test(text)) return text.replace(re, out);
  return text;
}

export function translate(lang: Language, text: string, vars?: Vars): string {
  const base = lang === 'ms' ? toMalay(text) : text;
  if (!vars) return base;
  return base.replace(/\{(\w+)\}/g, (m, k) => (vars[k] == null ? '' : String(vars[k])));
}

/** For code outside components (alerts, formatters): the language set right now. */
export function tNow(text: string, vars?: Vars): string {
  return translate(getPrefs().language, text, vars);
}

/** Locale tag for dates: "2 Dis 2026" in Malay, "2 Dec 2026" in English. */
export function dateLocale(): string {
  return getPrefs().language === 'ms' ? 'ms-MY' : 'en-MY';
}

/** In components: re-renders in the new language when it changes. */
export function useT() {
  const { lang } = useLanguage();
  return useCallback((text: string, vars?: Vars) => translate(lang, text, vars), [lang]);
}
