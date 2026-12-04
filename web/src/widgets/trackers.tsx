import { Check, Flame, SkipForward, Star, Undo2 } from 'lucide-react';
import { onSubmit } from '../components/ui';
import { useApp } from '../data/AppData';
import { setEntry } from '../data/store';
import { isDone, streak, valueText } from '../lib/logic';
import type { Tracker } from '../lib/model';

/** One tracker on one date, updated in place. */
export function TrackerRow({ tracker: t, date }: { tracker: Tracker; date: string }) {
  const { uid, days, today, run } = useApp();
  const entry = days.get(date)?.entries?.[t.id];
  const done = isDone(t, entry);
  const set = (next: { v?: number; skip?: boolean }) => run(setEntry(uid, date, t.id, next));
  const run_ = date === today ? streak(t, days, today) : 0;

  return (
    <li className={`tracker-row ${done ? 'done' : ''}`} data-tracker={t.name}>
      {t.type === 'check' ? (
        <button type="button" className="check" aria-pressed={done} aria-label={`Done: ${t.name}`} onClick={() => set({ v: done ? 0 : 1, skip: false })}>
          <Check />
        </button>
      ) : (
        <span className="check" aria-hidden="true" data-on={done}><Check /></span>
      )}
      <div className="grow">
        <strong>{t.name}</strong>
        <small>
          {t.type === 'check' ? (entry?.skip ? 'Skipped' : done ? 'Done' : t.reminder ? `Reminder ${t.reminder}` : 'To do') : valueText(t, entry)}
          {t.goal > 0 && t.type !== 'check' ? ` · goal ${t.goal} ${t.type === 'duration' ? 'min' : t.unit}` : ''}
          {run_ > 1 && <span className="streak"><Flame /> {run_} in a row</span>}
        </small>
      </div>
      {t.type === 'rating' && (
        <div className="stars" role="group" aria-label={`Rate ${t.name}`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} aria-label={`${n} of 5`} aria-pressed={(entry?.v ?? 0) >= n} onClick={() => set({ v: n, skip: false })}><Star /></button>
          ))}
        </div>
      )}
      {(t.type === 'number' || t.type === 'duration' || t.type === 'quantity') && (
        <form className="inline" key={`${date}-${entry?.v}`} onSubmit={onSubmit((v) => v.value !== '' && set({ v: Number(v.value), skip: false }))}>
          <input name="value" type="number" min="0" max="1000000" step="any" inputMode="decimal" aria-label={`${t.name} value`} placeholder={t.type === 'duration' ? 'min' : t.unit || '0'} defaultValue={entry?.v ?? ''} />
          <button type="submit" className="small">Save</button>
        </form>
      )}
      <button type="button" className="icon" title={entry?.skip ? 'Undo skip' : 'Skip this day'} aria-label={`${entry?.skip ? 'Undo skip' : 'Skip'}: ${t.name}`} onClick={() => set({ v: 0, skip: !entry?.skip })}>
        {entry?.skip ? <Undo2 /> : <SkipForward />}
      </button>
    </li>
  );
}
