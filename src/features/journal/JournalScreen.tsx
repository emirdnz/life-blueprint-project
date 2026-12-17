import { Check, ChevronDown, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { newId, useLedger, useLedgerActions } from '@/data/queries';
import { addDaysIso, fromIso } from '@/domain/dates';
import { type GoalState, goalStates } from '@/domain/goals';
import { MAX_STEPS, NOTE_TAGS, stepProgress, weekOf, weekStart } from '@/domain/journal';
import type { Goal, Id, IsoDate, Note, PlanStep } from '@/domain/types';
import { Button } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { controlClass, Input, Select } from '@/ui/Field';
import { longDate, shortDate, useIntlLocale, useMoney } from '@/ui/format';
import { Segmented } from '@/ui/Segmented';
import { useUndoToast } from '@/ui/useUndoToast';
import { ScreenTitle } from '../shell/ScreenTitle';
import { useDueLabel } from './dueLabel';

const TABS = ['diary', 'plan', 'week'] as const;
type Tab = (typeof TABS)[number];
const isTab = (value: string | null): value is Tab => TABS.includes(value as Tab);

export function JournalScreen() {
  const { t } = useTranslation();
  const { view } = useLedger();
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tab: Tab = isTab(asked) ? asked : 'diary';
  const setTab = (next: Tab) => setParams(next === 'diary' ? {} : { tab: next }, { replace: true });
  if (!view) return null;
  const notes = tab === 'week' ? [] : view.notes.filter((n) => n.kind === tab);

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
        options={TABS.map((value) => ({ value, label: t(`journal.tabs.${value}`) }))}
      />
      {tab === 'week' ? (
        <Week notes={view.notes} today={view.today} />
      ) : (
        <>
          {tab === 'diary' ? (
            <NewDiary today={view.today} />
          ) : (
            <NewPlan goals={view.goals} today={view.today} />
          )}
          {notes.length ? (
            tab === 'diary' ? (
              <Diary notes={notes} />
            ) : (
              <Plans notes={notes} />
            )
          ) : (
            <p className="text-ink-3">{t(`journal.empty.${tab}`)}</p>
          )}
        </>
      )}
    </div>
  );
}

/**
 * Every change to a note ends in an undo. Undo reverses only that change (a field, a step), so a
 * later change to the same note stays.
 */
function useNotes() {
  const actions = useLedgerActions();
  const undoToast = useUndoToast();
  const update = (id: Id, fn: (note: Note) => Note) =>
    actions.patchMeta(({ notes = [] }) => ({
      notes: notes.map((n) =>
        n.id === id ? { ...fn(n), updatedAt: new Date().toISOString() } : n,
      ),
    }));
  return {
    change: async (
      id: Id,
      fn: (note: Note) => Note,
      undo: (note: Note) => Note,
      message: string,
    ) => {
      await update(id, fn);
      undoToast(message, () => update(id, undo));
    },
    add: async (note: Note, message: string) => {
      await actions.patchMeta(({ notes = [] }) => ({ notes: [...notes, note] }));
      undoToast(message, () =>
        actions.patchMeta(({ notes = [] }) => ({ notes: notes.filter((n) => n.id !== note.id) })),
      );
    },
    remove: async (note: Note, message: string) => {
      await actions.patchMeta(({ notes = [] }) => ({
        notes: notes.filter((n) => n.id !== note.id),
      }));
      undoToast(message, () =>
        actions.patchMeta(({ notes = [] }) => ({
          notes: notes.some((n) => n.id === note.id) ? notes : [...notes, note],
        })),
      );
    },
  };
}

const stamped = (note: Omit<Note, 'id' | 'createdAt' | 'updatedAt'>): Note => {
  const stamp = new Date().toISOString();
  return { ...note, id: newId(), createdAt: stamp, updatedAt: stamp };
};

function NewDiary({ today }: { today: IsoDate }) {
  const { t } = useTranslation();
  const { add } = useNotes();
  const [text, setText] = useState('');
  const [date, setDate] = useState(today);
  const [tags, setTags] = useState<string[]>([]);

  const submit = async () => {
    if (!text.trim()) return;
    await add(
      stamped({
        kind: 'diary',
        date: date || today,
        text: text.trim(),
        ...(tags.length && { tags }),
      }),
      t('journal.added'),
    );
    setText('');
    setTags([]);
  };

  return (
    <form
      className="flex flex-col gap-3 rounded-2xl border border-rule bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-1 text-sm">
        <span className="sr-only">{t('journal.diaryPlaceholder')}</span>
        <textarea
          value={text}
          rows={3}
          maxLength={2000}
          placeholder={t('journal.diaryPlaceholder')}
          onChange={(e) => setText(e.target.value)}
          className={cn(controlClass, 'h-auto min-h-24 resize-y py-2.5')}
        />
      </label>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <fieldset className="flex flex-1 flex-col gap-1 text-sm text-ink-3">
          <legend className="mb-1">{t('journal.tagsLabel')}</legend>
          <TagPicker value={tags} onChange={setTags} />
        </fieldset>
        <label className="flex flex-col gap-1 text-sm text-ink-3">
          {t('journal.date')}
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        <Button type="submit" variant="primary" disabled={!text.trim()}>
          {t('journal.add')}
        </Button>
      </div>
    </form>
  );
}

function TagPicker({ value, onChange }: { value: string[]; onChange: (tags: string[]) => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-wrap gap-1.5">
      {NOTE_TAGS.map((tag) => {
        const on = value.includes(tag);
        return (
          <button
            key={tag}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== tag) : [...value, tag])}
            className={cn(
              'h-9 rounded-full border px-3.5 text-sm transition-colors',
              on ? 'border-pen bg-pen text-pen-ink' : 'border-rule text-ink-2 hover:bg-sunken',
            )}
          >
            {t(`journal.tags.${tag}`)}
          </button>
        );
      })}
    </div>
  );
}

function TagList({ tags }: { tags?: readonly string[] }) {
  const { t } = useTranslation();
  const known = (tags ?? []).filter((tag): tag is (typeof NOTE_TAGS)[number] =>
    NOTE_TAGS.includes(tag as (typeof NOTE_TAGS)[number]),
  );
  if (!known.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {known.map((tag) => (
        <span key={tag} className="rounded-full bg-sunken px-2 py-0.5 text-xs text-ink-2">
          {t(`journal.tags.${tag}`)}
        </span>
      ))}
    </span>
  );
}

function RemoveButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      aria-label={t('journal.remove')}
      onClick={onClick}
      className="text-ink-3 opacity-60 group-hover:opacity-100 hover:text-loss"
    >
      <Trash2 className="size-4" />
    </button>
  );
}

function Diary({ notes }: { notes: readonly Note[] }) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const { remove } = useNotes();
  const [tag, setTag] = useState<string>('all');
  const shown = tag === 'all' ? notes : notes.filter((n) => n.tags?.includes(tag));
  const days = new Map<IsoDate, Note[]>();
  for (const note of [...shown].sort((a, b) => b.date.localeCompare(a.date))) {
    days.set(note.date, [...(days.get(note.date) ?? []), note]);
  }
  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label={t('journal.tagsLabel')}
        size="sm"
        value={tag}
        onChange={setTag}
        className="w-fit max-w-full overflow-x-auto"
        options={[
          { value: 'all', label: t('journal.allTags') },
          ...NOTE_TAGS.map((value) => ({ value, label: t(`journal.tags.${value}`) })),
        ]}
      />
      {days.size ? (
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
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <p className="whitespace-pre-wrap">{note.text}</p>
                      <TagList tags={note.tags} />
                    </div>
                    <RemoveButton onClick={() => void remove(note, t('journal.removed'))} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-ink-3">{t('journal.noTagged')}</p>
      )}
    </div>
  );
}

function GoalSelect({
  goals,
  value,
  onChange,
  id,
}: {
  goals: readonly Goal[];
  value: Id | undefined;
  onChange: (goalId: Id | undefined) => void;
  id?: string;
}) {
  const { t } = useTranslation();
  return (
    <Select id={id} value={value ?? ''} onChange={(e) => onChange(e.target.value || undefined)}>
      <option value="">{t('journal.savingNone')}</option>
      {goals.map((goal) => (
        <option key={goal.id} value={goal.id}>
          {goal.name}
        </option>
      ))}
    </Select>
  );
}

function NewPlan({ goals, today }: { goals: readonly Goal[]; today: IsoDate }) {
  const { t } = useTranslation();
  const { add } = useNotes();
  const [text, setText] = useState('');
  const [date, setDate] = useState('');
  const [goalId, setGoalId] = useState<Id | undefined>();

  const submit = async () => {
    if (!text.trim()) return;
    await add(
      stamped({ kind: 'plan', date: date || today, text: text.trim(), ...(goalId && { goalId }) }),
      t('journal.added'),
    );
    setText('');
    setDate('');
    setGoalId(undefined);
  };

  return (
    <form
      className="flex flex-col gap-2 rounded-2xl border border-rule bg-surface p-4 sm:flex-row sm:flex-wrap sm:items-end"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-1 flex-col gap-1 text-sm sm:min-w-64">
        <span className="sr-only">{t('journal.planPlaceholder')}</span>
        <Input
          value={text}
          maxLength={500}
          placeholder={t('journal.planPlaceholder')}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1 text-sm text-ink-3">
        {t('journal.due')}
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </label>
      {goals.length > 0 && (
        <label className="flex flex-col gap-1 text-sm text-ink-3" title={t('journal.savingHint')}>
          {t('journal.saving')}
          <GoalSelect goals={goals} value={goalId} onChange={setGoalId} />
        </label>
      )}
      <Button type="submit" variant="primary" disabled={!text.trim()}>
        {t('journal.add')}
      </Button>
    </form>
  );
}

function usePlanActions() {
  const { t } = useTranslation();
  const { change } = useNotes();
  const setSteps = (fn: (steps: PlanStep[]) => PlanStep[]) => (n: Note) => ({
    ...n,
    steps: fn(n.steps ?? []),
  });
  return {
    toggle: (note: Note) =>
      change(
        note.id,
        (n) => ({ ...n, done: !note.done }),
        (n) => ({ ...n, done: note.done }),
        t(note.done ? 'journal.reopened' : 'journal.finished', { text: note.text }),
      ),
    addStep: (note: Note, text: string) => {
      const step: PlanStep = { id: newId(), text };
      return change(
        note.id,
        setSteps((steps) => [...steps, step]),
        setSteps((steps) => steps.filter((s) => s.id !== step.id)),
        t('journal.stepAdded'),
      );
    },
    toggleStep: (note: Note, step: PlanStep) =>
      change(
        note.id,
        setSteps((steps) => steps.map((s) => (s.id === step.id ? { ...s, done: !step.done } : s))),
        setSteps((steps) => steps.map((s) => (s.id === step.id ? { ...s, done: step.done } : s))),
        t(step.done ? 'journal.stepOpen' : 'journal.stepDone'),
      ),
    removeStep: (note: Note, step: PlanStep) => {
      const at = (note.steps ?? []).findIndex((s) => s.id === step.id);
      return change(
        note.id,
        setSteps((steps) => steps.filter((s) => s.id !== step.id)),
        setSteps((steps) =>
          steps.some((s) => s.id === step.id)
            ? steps
            : [...steps.slice(0, at), step, ...steps.slice(at)],
        ),
        t('journal.stepRemoved'),
      );
    },
    setDate: (note: Note, date: IsoDate) =>
      change(
        note.id,
        (n) => ({ ...n, date }),
        (n) => ({ ...n, date: note.date }),
        t('journal.dateChanged'),
      ),
    setGoal: (note: Note, goalId: Id | undefined) =>
      change(
        note.id,
        (n) => ({ ...n, goalId }),
        (n) => ({ ...n, goalId: note.goalId }),
        t(goalId ? 'journal.linked' : 'journal.unlinked'),
      ),
  };
}

function Plans({ notes }: { notes: readonly Note[] }) {
  const { t } = useTranslation();
  const { view } = useLedger();
  const states = useMemo(
    () =>
      view
        ? new Map(
            goalStates(view.goals, view.accounts, view.transactions, view.today).map((s) => [
              s.goal.id,
              s,
            ]),
          )
        : new Map<Id, GoalState>(),
    [view],
  );
  if (!view) return null;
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
                <PlanRow
                  key={note.id}
                  note={note}
                  today={view.today}
                  goals={view.goals}
                  saving={note.goalId ? states.get(note.goalId) : undefined}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function DoneBox({ note, onClick }: { note: Note; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={Boolean(note.done)}
      aria-label={note.text}
      onClick={onClick}
      className={cn(
        'grid size-5 shrink-0 place-items-center rounded-md border',
        note.done ? 'border-pen bg-pen text-pen-ink' : 'border-ink-3',
      )}
    >
      {note.done && <Check className="size-3.5" />}
    </button>
  );
}

function PlanRow({
  note,
  today,
  goals,
  saving,
}: {
  note: Note;
  today: IsoDate;
  goals: readonly Goal[];
  saving: GoalState | undefined;
}) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const money = useMoney();
  const due = useDueLabel();
  const { remove } = useNotes();
  const plan = usePlanActions();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState('');
  const progress = stepProgress(note);
  const full = progress.total >= MAX_STEPS;
  const label = due(note, today);
  const detailsId = `plan-${note.id}`;

  return (
    <li className="group rounded-xl border border-rule bg-surface">
      <div className="flex items-center gap-3 px-4 py-3">
        <DoneBox note={note} onClick={() => void plan.toggle(note)} />
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <p className={cn('truncate', note.done && 'text-ink-3 line-through')}>{note.text}</p>
          <p className="flex flex-wrap gap-x-3 text-xs text-ink-3">
            {progress.total > 0 && <span>{t('journal.stepCount', progress)}</span>}
            {saving && (
              <span>
                {t('journal.saving')}: {Math.round(saving.progress * 100)}%
              </span>
            )}
          </p>
        </div>
        <span className="text-right text-sm text-ink-3">
          {shortDate(note.date, locale)}
          {!note.done && (
            <span className={cn('block text-xs', label.late && 'text-loss')}>{label.text}</span>
          )}
        </span>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          aria-label={t('journal.details')}
          onClick={() => setOpen(!open)}
          className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-sunken hover:text-ink"
        >
          <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
        </button>
        <RemoveButton onClick={() => void remove(note, t('journal.removed'))} />
      </div>
      {open && (
        <div id={detailsId} className="flex flex-col gap-3 border-t border-rule px-4 py-3">
          <div>
            <h3 className="text-sm font-medium text-ink-2">{t('journal.steps')}</h3>
            {(note.steps ?? []).length > 0 && (
              <ul className="mt-1.5 flex flex-col gap-1">
                {(note.steps ?? []).map((s) => (
                  <li key={s.id} className="group/step flex items-center gap-2.5 text-sm">
                    <button
                      type="button"
                      aria-pressed={Boolean(s.done)}
                      aria-label={s.text}
                      onClick={() => void plan.toggleStep(note, s)}
                      className={cn(
                        'grid size-4.5 shrink-0 place-items-center rounded border',
                        s.done ? 'border-pen bg-pen text-pen-ink' : 'border-ink-3',
                      )}
                    >
                      {s.done && <Check className="size-3" />}
                    </button>
                    <span className={cn('flex-1', s.done && 'text-ink-3 line-through')}>
                      {s.text}
                    </span>
                    <RemoveButton onClick={() => void plan.removeStep(note, s)} />
                  </li>
                ))}
              </ul>
            )}
            <form
              className="mt-2 flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!step.trim() || full) return;
                void plan.addStep(note, step.trim());
                setStep('');
              }}
            >
              <Input
                value={step}
                maxLength={200}
                aria-label={t('journal.addStep')}
                placeholder={t('journal.stepPlaceholder')}
                disabled={full}
                onChange={(e) => setStep(e.target.value)}
              />
              <Button type="submit" size="sm" className="h-11" disabled={!step.trim() || full}>
                {t('journal.addStep')}
              </Button>
            </form>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row">
            <label className="flex flex-col gap-1 text-sm text-ink-3">
              {t('journal.due')}
              <Input
                type="date"
                value={note.date}
                onChange={(e) => e.target.value && void plan.setDate(note, e.target.value)}
              />
            </label>
            {goals.length > 0 && (
              <label className="flex flex-1 flex-col gap-1 text-sm text-ink-3">
                {t('journal.saving')}
                <GoalSelect
                  goals={goals}
                  value={saving ? note.goalId : undefined}
                  onChange={(goalId) => void plan.setGoal(note, goalId)}
                />
              </label>
            )}
          </div>
          {saving && (
            <div className="flex flex-col gap-1.5">
              <div className="h-2 overflow-hidden rounded-full bg-sunken">
                <div
                  className="h-full rounded-full bg-pen"
                  style={{ width: `${Math.round(saving.progress * 100)}%` }}
                />
              </div>
              <p className="text-sm text-ink-3">
                {saving.goal.name} ·{' '}
                <span className="amount">
                  {t('journal.savedOf', {
                    saved: money(saving.saved),
                    target: money(saving.goal.target),
                  })}
                </span>
              </p>
            </div>
          )}
          {goals.length > 0 && !saving && (
            <p className="text-xs text-ink-3">{t('journal.savingHint')}</p>
          )}
        </div>
      )}
    </li>
  );
}

function Week({ notes, today }: { notes: readonly Note[]; today: IsoDate }) {
  const { t } = useTranslation();
  const locale = useIntlLocale();
  const plan = usePlanActions();
  const [start, setStart] = useState(() => weekStart(today));
  const days = weekOf(notes, start);
  const range = new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatRange(fromIso(start), fromIso(addDaysIso(start, 6)));
  const empty = days.every((d) => !d.diary.length && !d.plans.length);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('journal.week.prev')}
          onClick={() => setStart(addDaysIso(start, -7))}
        >
          <ChevronLeft />
        </Button>
        <h2 className="min-w-44 text-center font-medium">{range}</h2>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t('journal.week.next')}
          onClick={() => setStart(addDaysIso(start, 7))}
        >
          <ChevronRight />
        </Button>
        {start !== weekStart(today) && (
          <Button size="sm" onClick={() => setStart(weekStart(today))}>
            {t('journal.week.this')}
          </Button>
        )}
      </div>
      {empty && <p className="text-ink-3">{t('journal.week.empty')}</p>}
      <ol className="flex flex-col gap-2">
        {days.map((day) => (
          <li
            key={day.date}
            className={cn(
              'rounded-xl border border-rule bg-surface px-4 py-3',
              day.date === today && 'border-pen',
            )}
          >
            <h3 className="text-sm font-medium text-ink-3">{longDate(day.date, locale)}</h3>
            {day.diary.length + day.plans.length > 0 && (
              <ul className="mt-2 flex flex-col gap-2">
                {day.plans.map((note) => (
                  <li key={note.id} className="flex items-center gap-3">
                    <DoneBox note={note} onClick={() => void plan.toggle(note)} />
                    <p className={cn('flex-1', note.done && 'text-ink-3 line-through')}>
                      <span className="text-ink-3">{t('journal.goal')}: </span>
                      {note.text}
                    </p>
                  </li>
                ))}
                {day.diary.map((note) => (
                  <li key={note.id} className="flex flex-col gap-1">
                    <p className="whitespace-pre-wrap">{note.text}</p>
                    <TagList tags={note.tags} />
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
