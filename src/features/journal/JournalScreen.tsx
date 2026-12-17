import { Check, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import type { IsoDate, Note } from '@/domain/types';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { Input } from '@/ui/Field';
import { longDate, shortDate, useIntlLocale } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { useUndoToast } from '@/ui/useUndoToast';
import { ScreenTitle } from '../shell/ScreenTitle';

type Tab = Note['kind'];

export function JournalScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const [tab, setTab] = useState<Tab>('diary');
  if (!view) return null;
  const notes = view.notes.filter((n) => n.kind === tab);

  return (
    <div className="flex max-w-3xl flex-col gap-5">
      <header>
        <ScreenTitle screen="journal">{t('journal.title')}</ScreenTitle>
        <p className="mt-1 text-sm text-ink-3">{t('journal.lead')}</p>
      </header>
      <Segmented
        label={t('journal.title')}
        value={tab}
        onChange={setTab}
        className="w-fit"
        options={(['diary', 'plan'] as const).map((value) => ({
          value,
          label: t(`journal.tabs.${value}`),
        }))}
      />
      <NewNote key={tab} kind={tab} today={view.today} />
      {notes.length ? (
        tab === 'diary' ? (
          <Diary notes={notes} />
        ) : (
          <Plans notes={notes} />
        )
      ) : (
        <p className="text-ink-3">{t(`journal.empty.${tab}`)}</p>
      )}
    </div>
  );
}

function NewNote({ kind, today }: { kind: Tab; today: IsoDate }) {
  const { t } = useTranslation();
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  const [text, setText] = useState('');
  const [date, setDate] = useState(kind === 'diary' ? today : '');

  const add = async () => {
    if (!text.trim()) return;
    const stamp = new Date().toISOString();
    const note: Note = {
      id: newId(),
      kind,
      date: date || today,
      text: text.trim(),
      createdAt: stamp,
      updatedAt: stamp,
    };
    await actions.patchMeta(({ notes = [] }) => ({ notes: [...notes, note] }));
    setText('');
    undoToast(t('journal.added'), () =>
      actions.patchMeta(({ notes = [] }) => ({ notes: notes.filter((n) => n.id !== note.id) })),
    );
  };

  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-rule bg-surface p-4 sm:flex-row sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <label className="flex flex-1 flex-col gap-1 text-sm">
        <span className="sr-only">
          {t(`journal.${kind === 'diary' ? 'diaryPlaceholder' : 'planPlaceholder'}`)}
        </span>
        <Input
          value={text}
          maxLength={500}
          placeholder={t(kind === 'diary' ? 'journal.diaryPlaceholder' : 'journal.planPlaceholder')}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-ink-3">
        {t(kind === 'diary' ? 'journal.date' : 'journal.due')}
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      <Button type="submit" variant="primary" disabled={!text.trim()}>
        {t('journal.add')}
      </Button>
    </form>
  );
}

function useRemove() {
  const { t } = useTranslation();
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  return async (note: Note) => {
    await actions.patchMeta(({ notes = [] }) => ({ notes: notes.filter((n) => n.id !== note.id) }));
    undoToast(t('journal.removed'), () =>
      actions.patchMeta(({ notes = [] }) => ({
        notes: notes.some((n) => n.id === note.id) ? notes : [...notes, note],
      })),
    );
  };
}

function Diary({ notes }: { notes: readonly Note[] }) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const remove = useRemove();
  const days = new Map<IsoDate, Note[]>();
  for (const note of [...notes].sort((a, b) => b.date.localeCompare(a.date))) {
    days.set(note.date, [...(days.get(note.date) ?? []), note]);
  }
  return (
    <ol className="flex flex-col gap-4">
      {[...days].map(([date, list]) => (
        <li key={date}>
          <h2 className="text-sm font-medium text-ink-3">{longDate(date, locale)}</h2>
          <ul className="mt-2 flex flex-col gap-1.5">
            {list.map((note) => (
              <li
                key={note.id}
                className="group flex items-start gap-3 rounded-xl border border-rule bg-surface px-4 py-3"
              >
                <p className="flex-1 whitespace-pre-wrap">{note.text}</p>
                <button
                  type="button"
                  aria-label={t('journal.remove')}
                  onClick={() => void remove(note)}
                  className="text-ink-3 opacity-60 group-hover:opacity-100 hover:text-loss"
                >
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  );
}

function Plans({ notes }: { notes: readonly Note[] }) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const actions = useLedgerActions();
  const remove = useRemove();
  const undoToast = useUndoToast();
  const toggle = async (note: Note) => {
    const put = (next: Note) =>
      actions.patchMeta(({ notes: all = [] }) => ({
        notes: all.map((n) => (n.id === next.id ? next : n)),
      }));
    await put({ ...note, done: !note.done, updatedAt: new Date().toISOString() });
    undoToast(t(note.done ? 'journal.reopened' : 'journal.finished', { text: note.text }), () =>
      put(note),
    );
  };
  const sorted = [...notes].sort((a, b) => a.date.localeCompare(b.date));
  return (
    <div className="flex flex-col gap-5">
      {([false, true] as const).map((done) => {
        const list = sorted.filter((n) => Boolean(n.done) === done);
        if (!list.length) return null;
        return (
          <section key={String(done)}>
            <h2 className="text-sm font-medium text-ink-3">
              {t(done ? 'journal.done' : 'journal.open')}
            </h2>
            <ul className="mt-2 flex flex-col gap-1.5">
              {list.map((note) => (
                <li
                  key={note.id}
                  className="group flex items-center gap-3 rounded-xl border border-rule bg-surface px-4 py-3"
                >
                  <button
                    type="button"
                    aria-pressed={done}
                    aria-label={note.text}
                    onClick={() => void toggle(note)}
                    className={cn(
                      'grid size-5 shrink-0 place-items-center rounded-md border',
                      done ? 'border-pen bg-pen text-pen-ink' : 'border-ink-3',
                    )}
                  >
                    {done && <Check className="size-3.5" />}
                  </button>
                  <p className={cn('flex-1', done && 'text-ink-3 line-through')}>{note.text}</p>
                  <span className="text-sm text-ink-3">{shortDate(note.date, locale)}</span>
                  <button
                    type="button"
                    aria-label={t('journal.remove')}
                    onClick={() => void remove(note)}
                    className="text-ink-3 opacity-60 group-hover:opacity-100 hover:text-loss"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
