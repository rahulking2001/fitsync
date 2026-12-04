import { useState } from 'react';
import { useApp } from '../data/AppData';
import { saveTracker } from '../data/store';
import type { InputType, Kind, Schedule, Tracker, TrackerInput } from '../lib/model';
import { Modal, onSubmit } from './ui';

export type TrackerDraft = Partial<Tracker> & { kind: Kind };

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TYPES: [InputType, string][] = [['check', 'Checkbox'], ['number', 'Number'], ['duration', 'Duration (minutes)'], ['quantity', 'Quantity'], ['rating', 'Rating (1–5)']];

export function newTracker(draft: TrackerDraft, today: string): TrackerInput {
  return {
    name: '', description: '', category: '', type: 'check', unit: '', goal: 0,
    schedule: { type: draft.kind === 'task' ? 'once' : 'daily', days: [], every: 2 },
    startDate: today, status: 'active', pauses: [], shared: false, reminder: '', createdAt: Date.now(),
    ...draft,
  };
}

export function TrackerForm({ draft, onClose, onSaved, askHome }: { draft: TrackerDraft; onClose: () => void; onSaved?: (id: string, showOnHome: boolean) => void; askHome?: boolean }) {
  const { uid, today, run, pair } = useApp();
  const base = { ...newTracker(draft, today), ...draft };
  const [type, setType] = useState<InputType>(base.type);
  const [repeat, setRepeat] = useState<Schedule['type']>(base.schedule.type);
  const [picked, setPicked] = useState<number[]>(base.schedule.days);
  const [error, setError] = useState('');
  const title = draft.id ? `Edit ${draft.kind}` : `New ${draft.kind}`;

  return (
    <Modal title={title} onClose={onClose}>
      <form onSubmit={onSubmit((v) => {
        const days = repeat === 'weekly' ? [Number(v.weekday)] : repeat === 'weekdays' ? picked : [];
        if (repeat === 'weekdays' && !days.length) return setError('Choose at least one weekday.');
        const id = draft.id ?? crypto.randomUUID();
        run(saveTracker(uid, {
          ...newTracker(draft, today),
          name: v.name.trim(), description: v.description.trim(), category: v.category.trim(),
          type, unit: type === 'duration' ? 'min' : (v.unit ?? '').trim(), goal: Number(v.goal) || 0,
          schedule: { type: repeat, days, every: Math.max(1, Number(v.every) || 1) },
          startDate: v.startDate, reminder: v.reminder, shared: v.shared === 'on',
          status: base.status, pauses: base.pauses, createdAt: base.createdAt,
        }, id));
        onSaved?.(id, v.home === 'on');
        onClose();
      })}>
        <label>Name<input name="name" required maxLength={60} pattern=".*\S.*" defaultValue={base.name} /></label>
        <label>Description<input name="description" maxLength={300} defaultValue={base.description} /></label>
        <div className="grid-form">
          <label>Category<input name="category" maxLength={40} defaultValue={base.category} /></label>
          <label>Input type<select name="type" value={type} onChange={(e) => setType(e.target.value as InputType)}>{TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          {(type === 'number' || type === 'quantity') && <label>Unit<input name="unit" maxLength={20} defaultValue={base.unit} placeholder="km, pages…" /></label>}
          {type !== 'check' && <label>Goal (optional)<input name="goal" type="number" min="0" max="1000000" step="any" defaultValue={base.goal || ''} /></label>}
          <label>Repeats
            <select name="repeat" value={repeat} onChange={(e) => setRepeat(e.target.value as Schedule['type'])}>
              <option value="daily">Every day</option><option value="weekdays">Selected weekdays</option><option value="weekly">Once a week</option>
              <option value="every">Every few days</option><option value="once">One time</option>
            </select>
          </label>
          {repeat === 'weekly' && <label>Day<select name="weekday" defaultValue={base.schedule.days[0] ?? 1}>{WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>}
          {repeat === 'every' && <label>Every how many days<input name="every" type="number" min="1" max="365" defaultValue={base.schedule.every} /></label>}
          <label>{repeat === 'once' ? 'Date' : 'Starts'}<input name="startDate" type="date" required defaultValue={base.startDate} /></label>
          <label>Reminder (optional)<input name="reminder" type="time" defaultValue={base.reminder} onChange={() => { if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission(); }} /></label>
        </div>
        {repeat === 'weekdays' && (
          <div className="chips" role="group" aria-label="Weekdays">
            {WEEKDAYS.map((d, i) => <button type="button" className="chip" key={d} aria-pressed={picked.includes(i)} onClick={() => setPicked(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i])}>{d}</button>)}
          </div>
        )}
        <label className="toggle"><input type="checkbox" name="shared" defaultChecked={base.shared} />Share with {pair ? 'my partner' : 'a partner when connected'}</label>
        {!draft.id && askHome && <label className="toggle"><input type="checkbox" name="home" />Add its own widget to Home</label>}
        <p className="muted">Reminders appear only while FitSync is open in your browser.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}
