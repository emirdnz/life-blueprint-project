import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { readPreferences } from '@/app/preferences';
import en from './en';
import tr from './tr';

export type Locale = 'tr' | 'en';
export const LOCALES: Record<Locale, { label: string; intl: string }> = {
  tr: { label: 'Türkçe', intl: 'tr-TR' },
  en: { label: 'English', intl: 'en-US' },
};

declare module 'i18next' {
  interface CustomTypeOptions {
    resources: { translation: typeof tr };
  }
}

void i18n.use(initReactI18next).init({
  resources: { tr: { translation: tr }, en: { translation: en } },
  lng: readPreferences().locale,
  fallbackLng: 'en',
  interpolation: { escapeValue: false },
  returnNull: false,
});

export default i18n;
