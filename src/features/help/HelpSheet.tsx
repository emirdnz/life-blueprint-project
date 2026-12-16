import { Compass } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { readPreferences, setPreferences, usePreferences } from '@/app/preferences';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Sheet, sheetActions } from '@/ui/Sheet';
import {
  HELP_SCREENS,
  NEWS_VERSION,
  type HelpContent,
  type HelpItem,
  type HelpScreen,
} from './types';

/** The texts load when help is first opened, in the language on screen. */
function useHelpContent(wanted: boolean): HelpContent | undefined {
  const { locale } = usePreferences();
  const [loaded, setLoaded] = useState<{ locale: string; content: HelpContent }>();
  useEffect(() => {
    if (!wanted) return;
    let current = true;
    void (locale === 'tr' ? import('./content.tr') : import('./content.en')).then((module) => {
      if (current) setLoaded({ locale, content: module.default });
    });
    return () => {
      current = false;
    };
  }, [wanted, locale]);
  return loaded?.locale === locale ? loaded.content : undefined;
}

/**
 * Everything one screen can do, with examples. The other screens are one tap away, so the whole app
 * can be read from any "?". `onTour` points at the real things on the screen behind it.
 */
export function HelpSheet({
  open,
  onClose,
  screen,
  onTour,
}: {
  open: boolean;
  onClose: () => void;
  screen: HelpScreen;
  onTour?: () => void;
}) {
  const { t } = useTranslation();
  const content = useHelpContent(open);
  const [shown, setShown] = useState(screen);
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        onClose();
        setShown(screen);
      }}
      title={t('help.title')}
      description={t('help.lead')}
      wide
    >
      <div role="group" aria-label={t('help.screens')} className="flex flex-wrap gap-1.5">
        {HELP_SCREENS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === shown}
            onClick={() => setShown(name)}
            className={cn(
              'h-9 rounded-full border px-3 text-sm transition-colors sm:h-8',
              name === shown
                ? 'border-pen bg-pen-soft text-ink'
                : 'border-rule text-ink-2 hover:border-ink-3',
            )}
          >
            {name === 'everywhere' ? t('help.everywhere') : t(`nav.${name}`)}
          </button>
        ))}
      </div>
      {content && <HelpList items={content.screens[shown]} />}
      {onTour && shown === screen && (
        <div className={cn(sheetActions, 'mt-5')}>
          <Button
            variant="primary"
            className="ml-auto"
            onClick={() => {
              onClose();
              onTour();
            }}
          >
            <Compass />
            {t('help.show')}
          </Button>
        </div>
      )}
    </Sheet>
  );
}

function HelpList({ items }: { items: readonly HelpItem[] }) {
  return (
    <ul className="mt-4 divide-y divide-rule">
      {items.map((item) => (
        <li key={item.title} className="py-3.5 first:pt-1 last:pb-1">
          <h3 className="text-[0.9375rem] font-medium">{item.title}</h3>
          <p className="mt-0.5 text-sm leading-relaxed text-ink-2">{item.text}</p>
          {item.examples && (
            <p className="mt-2 flex flex-wrap gap-1.5">
              {item.examples.map((example) => (
                <span key={example} className="rounded-lg bg-sunken px-2.5 py-1 text-sm text-ink">
                  {example}
                </span>
              ))}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

/**
 * What changed since this device last saw the app, once. Someone who has just started sees the
 * tours instead: to them everything is new.
 */
export function News() {
  const { t } = useTranslation();
  const { newsSeen } = usePreferences();
  const unseen = newsSeen < NEWS_VERSION;
  const content = useHelpContent(unseen);
  const close = () => setPreferences({ newsSeen: NEWS_VERSION });
  useEffect(() => {
    if (unseen && readPreferences().toursSeen.length === 0) close();
  }, [unseen]);
  if (!unseen || !content) return null;
  return (
    <Sheet
      open
      onOpenChange={(next) => !next && close()}
      title={t('help.news')}
      description={t('help.newsLead')}
    >
      <HelpList items={content.news} />
      <div className={cn(sheetActions, 'mt-5')}>
        <Button variant="primary" className="ml-auto min-w-32" onClick={close}>
          {t('tour.done')}
        </Button>
      </div>
    </Sheet>
  );
}
