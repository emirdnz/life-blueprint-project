import { setPreferences, usePreferences } from '@/app/preferences';
import { LOCALES, type Locale } from '@/i18n';
import { Segmented } from '@/ui/Segmented';

export function LanguageSwitch({ className }: { className?: string }) {
  const { locale } = usePreferences();
  return (
    <Segmented
      size="sm"
      label="Language"
      value={locale}
      onChange={(next: Locale) => setPreferences({ locale: next })}
      options={(Object.keys(LOCALES) as Locale[]).map((l) => ({
        value: l,
        label: l.toUpperCase(),
      }))}
      className={className}
    />
  );
}
