import { getDoc, doc, onSnapshot } from 'firebase/firestore';
import { Check, Copy, Link2Off, UserPlus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Avatar, Empty, Modal, onSubmit } from '../components/ui';
import { SHARE_DAYS, useApp } from '../data/AppData';
import { acceptInvite, cancelInvite, cleanCode, createInvite, disconnect, invitesQuery, saveTracker, updateProfileFields } from '../data/store';
import { db } from '../firebase/app';
import { addDays, formatDate, range } from '../lib/dates';
import { formatDuration } from '../lib/logic';
import type { Share, SharedDay } from '../lib/model';

const SHARE_LABELS: [keyof Share, string][] = [['water', 'Water'], ['steps', 'Steps'], ['sleep', 'Sleep duration'], ['workouts', 'Workout names and duration'], ['nutrition', 'Protein and calorie totals']];

export function TogetherPage() {
  const { pair, partner } = useApp();
  return (
    <>
      <header className="page-head"><h1>Together</h1></header>
      {!pair || !partner ? <Connect /> : <Connected />}
      <Sharing />
    </>
  );
}

function Connect() {
  const { uid, run } = useApp();
  const [codes, setCodes] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => onSnapshot(invitesQuery(uid), (snap) => {
    setCodes(snap.docs.filter((d) => (d.data().expiresAt?.toMillis() ?? 0) > Date.now()).map((d) => d.id));
  }, () => setCodes([])), [uid]);

  async function join(code: string) {
    setError('');
    if (code.length !== 12) return setError('A code has 12 letters and numbers.');
    setBusy(true);
    try {
      const invite = await getDoc(doc(db, 'invites', code));
      if (!invite.exists()) setError('That code does not exist or has already been used.');
      else if (invite.data().ownerUid === uid) setError('That is your own code. Send it to the other person.');
      else await acceptInvite(uid, invite.data().ownerUid as string, code);
    } catch {
      setError('That code could not be used. It may have expired.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-grid">
      <section className="card">
        <h2>Invite someone</h2>
        <p className="muted">Create a code and send it privately. It works once and expires after 7 days.</p>
        {codes.map((code) => (
          <div key={code} className="code-row">
            <code data-testid="invite-code">{code.match(/.{4}/g)!.join('-')}</code>
            <button type="button" className="chip" onClick={() => void navigator.clipboard.writeText(code).then(() => setCopied(true), () => setCopied(false))}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy'}</button>
            <button type="button" className="chip" onClick={() => run(cancelInvite(code))}>Cancel</button>
          </div>
        ))}
        {codes.length === 0 && <button type="button" onClick={() => run(createInvite(uid))}><UserPlus />Create code</button>}
      </section>
      <section className="card">
        <h2>Enter a code</h2>
        <form onSubmit={onSubmit((v) => void join(cleanCode(v.code)))}>
          <label>Code from the other person<input name="code" required autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={20} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button type="submit" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
        </form>
      </section>
    </div>
  );
}

function Connected() {
  const { pair, partner, today, run } = useApp();
  const [date, setDate] = useState(today);
  const [asking, setAsking] = useState(false);
  const day = partner!.days.get(date);
  return (
    <section className="card" data-testid="partner-section">
      <div className="row between wrap">
        <div className="row">
          <Avatar name={partner!.name} avatar={partner!.avatar} size={52} />
          <div><h2>{partner!.name}</h2><small>Connected · updates live</small></div>
        </div>
        <label>Date<input type="date" value={date} min={addDays(today, -(SHARE_DAYS - 1))} max={today} onChange={(e) => setDate(e.target.value || today)} /></label>
      </div>
      <PartnerDay day={day} />
      <h3>Last 7 days</h3>
      <ul className="list">
        {range(addDays(today, -6), today).reverse().map((d) => {
          const s = partner!.days.get(d);
          return (
            <li key={d}>
              <div className="grow"><strong>{formatDate(d)}</strong><small>{[s?.items && `${s.items.filter((i) => i.done).length}/${s.items.filter((i) => !i.skip).length} habits`, ...(s?.workouts ?? []).map((w) => w.name)].filter(Boolean).join(' · ') || 'Nothing shared'}</small></div>
              <button type="button" className="link" onClick={() => setDate(d)}>View</button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="secondary" onClick={() => setAsking(true)}><Link2Off />Disconnect</button>
      {asking && (
        <Modal title="Disconnect?" onClose={() => setAsking(false)}>
          <p>Shared copies are removed for both of you. Your own records stay.</p>
          <button type="button" onClick={() => { run(disconnect(pair!.id, pair!.members)); setAsking(false); }}>Disconnect</button>
        </Modal>
      )}
    </section>
  );
}

function PartnerDay({ day }: { day?: SharedDay }) {
  if (!day) return <Empty>Nothing shared for this date.</Empty>;
  const stats = [
    day.water !== undefined && ['Water', `${day.water} / ${day.waterGoal} ml`],
    day.steps !== undefined && ['Steps', `${day.steps.toLocaleString('en-IN')} / ${day.stepGoal?.toLocaleString('en-IN')}`],
    day.sleepMin !== undefined && ['Sleep', formatDuration(day.sleepMin)],
    day.protein !== undefined && ['Protein', `${day.protein} g`],
    day.calories ? ['Calories', `${day.calories} kcal`] : false,
  ].filter((s): s is string[] => Boolean(s));
  return (
    <>
      <dl className="stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <ul className="list">
        {day.items?.map((i, n) => (
          <li key={n} data-shared={i.name}><div className="grow"><strong>{i.name}</strong><small>{i.text}{i.streak > 1 ? ` · ${i.streak} in a row` : ''}</small></div><span className={`chip ${i.done ? 'on' : ''}`}>{i.done ? 'Done' : i.skip ? 'Skipped' : 'To do'}</span></li>
        ))}
        {day.workouts?.map((w, n) => <li key={`w${n}`}><div className="grow"><strong>{w.name}</strong><small>{w.minutes} min · {w.exercises} exercises</small></div><span className="chip on">Workout</span></li>)}
      </ul>
    </>
  );
}

function Sharing() {
  const { uid, share, trackers, run } = useApp();
  const list = trackers.filter((t) => t.status !== 'archived');
  return (
    <section className="card">
      <h2>What you share</h2>
      <p className="muted">Everything starts private. Notes and food names are never shared.</p>
      <div className="toggle-grid">
        {SHARE_LABELS.map(([key, text]) => <label className="toggle" key={key}><input type="checkbox" checked={share[key]} onChange={(e) => run(updateProfileFields(uid, { share: { ...share, [key]: e.target.checked } }))} />{text}</label>)}
      </div>
      <h3>Habits, tasks and trackers</h3>
      {list.length === 0 && <Empty>None yet.</Empty>}
      <div className="toggle-grid">
        {list.map((t) => <label className="toggle" key={t.id}><input type="checkbox" checked={t.shared} onChange={(e) => run(saveTracker(uid, { ...t, shared: e.target.checked }, t.id))} />{t.name}</label>)}
      </div>
    </section>
  );
}
