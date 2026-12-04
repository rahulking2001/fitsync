import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, sortableKeyboardCoordinates, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, EyeOff, GripVertical, LayoutGrid, Maximize2, Plus, RotateCcw, Target, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { TrackerForm, newTracker, type TrackerDraft } from '../components/TrackerForm';
import { Empty, Modal, onSubmit } from '../components/ui';
import { useApp } from '../data/AppData';
import { saveTracker, updateProfileFields } from '../data/store';
import { formatDate } from '../lib/dates';
import type { WidgetConfig } from '../lib/model';
import { DEFAULT_LAYOUT, PRESETS, WIDGETS, type GoalKey } from '../widgets/registry';

const GOALS: Record<GoalKey, { label: string; min: number; max: number }> = {
  water: { label: 'Daily water goal (ml)', min: 250, max: 10000 },
  steps: { label: 'Daily step goal', min: 0, max: 100000 },
  sleepMin: { label: 'Sleep goal (minutes)', min: 0, max: 1440 },
  protein: { label: 'Daily protein target (g, 0 for none)', min: 0, max: 500 },
  workouts: { label: 'Workouts per week', min: 0, max: 14 },
};

function GoalDialog({ goal, onClose }: { goal: GoalKey; onClose: () => void }) {
  const { uid, goals, profile, run } = useApp();
  const current = goal === 'water' ? profile.preferences.waterGoalMl : goals[goal];
  return (
    <Modal title="Change target" onClose={onClose}>
      <form onSubmit={onSubmit((v) => {
        const value = Math.round(Number(v.goal));
        run(updateProfileFields(uid, goal === 'water' ? { preferences: { ...profile.preferences, waterGoalMl: value } } : { goals: { ...goals, [goal]: value } }));
        onClose();
      })}>
        <label>{GOALS[goal].label}<input name="goal" type="number" required min={GOALS[goal].min} max={GOALS[goal].max} defaultValue={current} /></label>
        <button type="submit">Save</button>
      </form>
    </Modal>
  );
}

function Widget({ config, editing, title, onChange, onRemove, onTarget }: {
  config: WidgetConfig; editing: boolean; title: string;
  onChange: (next: WidgetConfig) => void; onRemove: () => void; onTarget?: () => void;
}) {
  const { today } = useApp();
  const sortable = useSortable({ id: config.id, disabled: !editing });
  const Body = WIDGETS[config.type].component;
  return (
    <section
      ref={sortable.setNodeRef}
      className={`card widget span-${config.size} ${config.hidden ? 'hidden-widget' : ''} ${sortable.isDragging ? 'dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(sortable.transform), transition: sortable.transition }}
      data-widget={title}
    >
      <header>
        <h2>{title}</h2>
        {editing && (
          <div className="widget-tools">
            {onTarget && <button type="button" className="icon" aria-label={`Target for ${title}`} title="Change target" onClick={onTarget}><Target /></button>}
            <button type="button" className="icon" aria-label={`Resize ${title}`} title="Resize" onClick={() => onChange({ ...config, size: ((config.size % 3) + 1) as 1 | 2 | 3 })}><Maximize2 /></button>
            <button type="button" className="icon" aria-label={`${config.hidden ? 'Show' : 'Hide'} ${title}`} title={config.hidden ? 'Show' : 'Hide'} onClick={() => onChange({ ...config, hidden: !config.hidden })}>{config.hidden ? <EyeOff /> : <Eye />}</button>
            <button type="button" className="icon" aria-label={`Remove ${title}`} title="Remove" onClick={onRemove}><Trash2 /></button>
            <button type="button" className="icon grip" aria-label={`Move ${title}`} title="Drag to move" {...sortable.attributes} {...sortable.listeners}><GripVertical /></button>
          </div>
        )}
      </header>
      {/* Controls inside are switched off while arranging, to avoid accidental entries. */}
      <div className="widget-body" inert={editing}><Body date={today} config={config} /></div>
    </section>
  );
}

export function HomePage() {
  const { uid, profile, trackers, today, run, loaded } = useApp();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [target, setTarget] = useState<GoalKey | null>(null);
  const [draft, setDraft] = useState<TrackerDraft | null>(null);
  const layout = (profile.layout ?? DEFAULT_LAYOUT).filter((w) => WIDGETS[w.type]);
  const visible = layout.filter((w) => editing || !w.hidden);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const save = (next: WidgetConfig[]) => run(updateProfileFields(uid, { layout: next }));
  const add = (type: string, trackerId?: string) => {
    const id = trackerId ? `tracker-${trackerId}` : layout.some((w) => w.id === type) ? `${type}-${Date.now()}` : type;
    save([...layout, { id, type, size: WIDGETS[type].size, ...(trackerId ? { trackerId } : {}) }]);
  };
  const dragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    save(arrayMove(layout, layout.findIndex((w) => w.id === active.id), layout.findIndex((w) => w.id === over.id)));
  };
  const title = (w: WidgetConfig) => (w.type === 'tracker' ? trackers.find((t) => t.id === w.trackerId)?.name ?? 'Deleted tracker' : WIDGETS[w.type].title);
  const onWidget = (trackerId: string) => layout.some((w) => w.trackerId === trackerId);

  const addPreset = (preset: (typeof PRESETS)[number]) => {
    const existing = trackers.find((t) => t.name === preset.name && t.status !== 'archived');
    const id = existing?.id ?? crypto.randomUUID();
    if (!existing) run(saveTracker(uid, newTracker({ kind: 'habit', ...preset }, today), id));
    add('tracker', id);
    setAdding(false);
  };

  return (
    <>
      <header className="page-head">
        <div>
          <p className="eyebrow">{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <h1>Hello, {profile.displayName}</h1>
        </div>
        <div className="chips">
          {editing && <button type="button" className="secondary" onClick={() => setAdding(true)}><Plus />Add widget</button>}
          {editing && <button type="button" className="secondary" onClick={() => save(DEFAULT_LAYOUT)}><RotateCcw />Reset</button>}
          <button type="button" className={editing ? '' : 'secondary'} onClick={() => setEditing(!editing)}><LayoutGrid />{editing ? 'Done' : 'Customize Home'}</button>
        </div>
      </header>
      {editing && <p className="muted">Drag the handle to reorder. Changes save as you make them.</p>}
      {!loaded ? <p role="status">Loading your day…</p> : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={dragEnd}>
          <SortableContext items={visible.map((w) => w.id)} strategy={rectSortingStrategy}>
            <div className="dashboard">
              {visible.map((w) => (
                <Widget
                  key={w.id} config={w} editing={editing} title={title(w)}
                  onChange={(next) => save(layout.map((x) => (x.id === next.id ? next : x)))}
                  onRemove={() => save(layout.filter((x) => x.id !== w.id))}
                  onTarget={WIDGETS[w.type].goal ? () => setTarget(WIDGETS[w.type].goal!) : undefined}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
      {loaded && visible.length === 0 && <Empty>Your Home is empty. Choose “Customize Home” to add widgets.</Empty>}

      {adding && (
        <Modal title="Add a widget" onClose={() => setAdding(false)}>
          <h3>Ready-made habits</h3>
          <div className="chips">
            {PRESETS.map((p) => {
              const existing = trackers.find((t) => t.name === p.name);
              return <button type="button" className="chip" key={p.name} disabled={Boolean(existing && onWidget(existing.id))} onClick={() => addPreset(p)}><Plus />{p.name}</button>;
            })}
            <button type="button" className="chip" onClick={() => { setAdding(false); setDraft({ kind: 'habit' }); }}><Plus />Custom habit</button>
            <button type="button" className="chip" onClick={() => { setAdding(false); setDraft({ kind: 'tracker', type: 'number' }); }}><Plus />Custom widget</button>
          </div>
          {trackers.some((t) => t.status !== 'archived' && !onWidget(t.id)) && (
            <>
              <h3>Your trackers</h3>
              <div className="chips">
                {trackers.filter((t) => t.status !== 'archived' && !onWidget(t.id)).map((t) => <button type="button" className="chip" key={t.id} onClick={() => { add('tracker', t.id); setAdding(false); }}><Plus />{t.name}</button>)}
              </div>
            </>
          )}
          {(['Daily habits', 'Fitness', 'Nutrition', 'Other'] as const).map((group) => (
            <div key={group}>
              <h3>{group}</h3>
              <div className="chips">
                {Object.entries(WIDGETS).filter(([type, w]) => w.group === group && type !== 'tracker').map(([type, w]) => (
                  <button type="button" className="chip" key={type} disabled={layout.some((x) => x.type === type)} onClick={() => { add(type); setAdding(false); }}><Plus />{w.title}</button>
                ))}
              </div>
            </div>
          ))}
        </Modal>
      )}
      {/* A custom widget is a tracker of your own, so it always gets a place on Home. */}
      {draft && <TrackerForm draft={draft} onClose={() => setDraft(null)} onSaved={(id) => add('tracker', id)} />}
      {target && <GoalDialog goal={target} onClose={() => setTarget(null)} />}
    </>
  );
}
