import uz from './locales/uz.json';

export type LocaleCode = 'uz';
export type TranslationDict = typeof uz;

const DICTS: Record<LocaleCode, TranslationDict> = {
  uz,
};

let currentLocale: LocaleCode = 'uz';

export function setLocale(locale: LocaleCode): void {
  currentLocale = locale;
}

export function getLocale(): LocaleCode {
  return currentLocale;
}

export function getDict(): TranslationDict {
  return DICTS[currentLocale];
}

export { uz };
