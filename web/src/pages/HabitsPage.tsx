import { Archive, ArchiveRestore, Pause, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TrackerForm, type TrackerDraft } from '../components/TrackerForm';
import { Empty, Modal } from '../components/ui';
import { useApp } from '../data/AppData';
import { removeTracker, saveTracker, updateProfileFields } from '../data/store';
import { addDays, formatDate, range } from '../lib/dates';
import { isDone, isDue, streak } from '../lib/logic';
import type { Kind, Tracker } from '../lib/model';
import { DEFAULT_LAYOUT } from '../widgets/registry';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function describe(t: Tracker) {
  const s = t.schedule;
  if (s.type === 'daily') return 'Every day';
  if (s.type === 'once') return `Once, on ${formatDate(t.startDate)}`;
  if (s.type === 'every') return `Every ${s.every} days`;
  return s.days.map((d) => DAY_NAMES[d]).join(', ');
}

export function HabitsPage() {
  const { uid, profile, trackers, days, today, run } = useApp();
  const [draft, setDraft] = useState<TrackerDraft | null>(null);
  const [filter, setFilter] = useState<Kind | 'archived'>('habit');
  const list = trackers.filter((t) => (filter === 'archived' ? t.status === 'archived' : t.kind === filter && t.status !== 'archived'));
  const layout = profile.layout ?? DEFAULT_LAYOUT;

  // Pausing and archiving record a date range, so earlier history stays as it was.
  const setStatus = (t: Tracker, status: Tracker['status']) => {
    const pauses = t.pauses.map((p) => (p.to === '' && status === 'active' ? { ...p, to: today } : p));
    if (status !== 'active' && !pauses.some((p) => p.to === '')) pauses.push({ from: today, to: '' });
    run(saveTracker(uid, { ...t, status, pauses }, t.id));
  };
  const remove = (t: Tracker) => {
    run(removeTracker(uid, t.id));
    run(updateProfileFields(uid, { layout: layout.filter((w) => w.trackerId !== t.id) }));
  };

  return (
    <>
      <header className="page-head">
        <h1>Habits & trackers</h1>
        <div className="chips">
          <button type="button" onClick={() => setDraft({ kind: 'habit' })}><Plus />New habit</button>
          <button type="button" className="secondary" onClick={() => setDraft({ kind: 'task' })}><Plus />Task</button>
          <button type="button" className="secondary" onClick={() => setDraft({ kind: 'tracker', type: 'number' })}><Plus />Tracker</button>
        </div>
      </header>
      <div className="tabs" role="group" aria-label="Filter">
        {([['habit', 'Habits'], ['task', 'Tasks'], ['tracker', 'Trackers'], ['archived', 'Archived']] as const).map(([k, label]) => (
          <button type="button" key={k} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>
        ))}
      </div>
      {list.length === 0 && <Empty>Nothing here yet.</Empty>}
      <div className="card-grid">
        {list.map((t) => (
          <article className="card" key={t.id} data-habit={t.name}>
            <div className="row between">
              <h2>{t.name}</h2>
              {t.status === 'paused' && <span className="chip">Paused</span>}
            </div>
            <p className="muted">{[describe(t), t.category, t.description, t.shared ? 'Shared' : 'Private'].filter(Boolean).join(' · ')}</p>
            <div className="history" aria-label="Last 14 days">
              {range(addDays(today, -13), today).map((d) => {
                const entry = days.get(d)?.entries?.[t.id];
                const state = isDone(t, entry) ? 'done' : entry?.skip ? 'skip' : isDue(t, d) ? 'missed' : 'off';
                return <i key={d} className={state} title={`${formatDate(d)}: ${state === 'off' ? 'not scheduled' : state === 'missed' ? 'not done' : state === 'skip' ? 'skipped' : 'done'}`} />;
              })}
            </div>
            <p><b>{streak(t, days, today)}</b> in a row</p>
            <div className="chips">
              <button type="button" className="chip" onClick={() => setDraft(t)}><Pencil />Edit</button>
              {t.status === 'active' && <button type="button" className="chip" onClick={() => setStatus(t, 'paused')}><Pause />Pause</button>}
              {t.status === 'paused' && <button type="button" className="chip" onClick={() => setStatus(t, 'active')}><Play />Resume</button>}
              {t.status !== 'archived'
                ? <button type="button" className="chip" onClick={() => setStatus(t, 'archived')}><Archive />Archive</button>
                : <button type="button" className="chip" onClick={() => setStatus(t, 'active')}><ArchiveRestore />Restore</button>}
              <DeleteButton name={t.name} onConfirm={() => remove(t)} />
            </div>
          </article>
        ))}
      </div>
      {draft && <TrackerForm draft={draft} askHome onClose={() => setDraft(null)} onSaved={(id, home) => home && run(updateProfileFields(uid, { layout: [...layout, { id: `tracker-${id}`, type: 'tracker', size: 1, trackerId: id }] }))} />}
    </>
  );
}

function DeleteButton({ name, onConfirm }: { name: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <>
      <button type="button" className="chip" onClick={() => setAsking(true)}><Trash2 />Delete</button>
      {asking && (
        <Modal title={`Delete “${name}”?`} onClose={() => setAsking(false)}>
          <p>It disappears from your history views. To keep past records visible, archive it instead.</p>
          <button type="button" onClick={onConfirm}>Delete permanently</button>
        </Modal>
      )}
    </>
  );
}
