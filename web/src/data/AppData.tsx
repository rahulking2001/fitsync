import { onSnapshot, query, where } from 'firebase/firestore';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { addDays, timeNow, todayKey } from '../lib/dates';
import { isDone, isDue, sharedSummary, stableJson } from '../lib/logic';
import {
  AVATAR_COLORS, DEFAULT_GOALS, DEFAULT_SHARE,
  type Avatar, type Day, type Goals, type Profile, type Share, type SharedDay, type Tracker,
} from '../lib/model';
import * as store from './store';

export interface Pair { id: string; members: string[] }
export interface Partner { uid: string; name: string; avatar?: Avatar; days: Map<string, SharedDay> }

/** How far back a partner can see. */
export const SHARE_DAYS = 31;
const HISTORY_DAYS = 120;

interface AppValue {
  uid: string;
  profile: Profile;
  goals: Goals;
  share: Share;
  avatar: Avatar;
  today: string;
  trackers: Tracker[];
  days: Map<string, Day>;
  loaded: boolean;
  pair: Pair | null;
  partner: Partner | null;
  /** Load older history, for example when the calendar moves back. */
  needFrom: (date: string) => void;
  /** Runs a write and shows a message if the database refuses it. */
  run: (write: Promise<unknown>) => void;
  notice: string;
  setNotice: (text: string) => void;
}

const AppContext = createContext<AppValue | null>(null);
export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppDataProvider');
  return value;
}

function useToday() {
  const [today, setToday] = useState(todayKey);
  useEffect(() => {
    const timer = setInterval(() => setToday(todayKey()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return today;
}

export function AppDataProvider({ uid, profile, children }: { uid: string; profile: Profile; children: ReactNode }) {
  const { deleting } = useAuth();
  const today = useToday();
  const [trackers, setTrackers] = useState<Tracker[] | null>(null);
  const [days, setDays] = useState<Map<string, Day> | null>(null);
  const [from, setFrom] = useState(() => addDays(todayKey(), -HISTORY_DAYS));
  const [pair, setPair] = useState<Pair | null>(null);
  const [partnerMember, setPartnerMember] = useState<{ name: string; avatar?: Avatar } | null>(null);
  const [partnerDays, setPartnerDays] = useState(new Map<string, SharedDay>());
  const [mine, setMine] = useState<Map<string, string> | null>(null);
  const [notice, setNotice] = useState('');

  const goals = useMemo(() => ({ ...DEFAULT_GOALS, ...profile.goals }), [profile.goals]);
  const share = useMemo(() => ({ ...DEFAULT_SHARE, ...profile.share }), [profile.share]);
  const avatar = useMemo(() => profile.avatar ?? { color: AVATAR_COLORS[0], photo: '' }, [profile.avatar]);

  const fail = useCallback(() => setNotice('That change could not be saved. Check your connection and try again.'), []);
  const run = useCallback((write: Promise<unknown>) => void write.catch(fail), [fail]);
  const loadFailed = useCallback(() => setNotice('Some data could not be loaded. Reload the page to try again.'), []);

  useEffect(
    () => onSnapshot(store.trackersRef(uid), (snap) => {
      const list = snap.docs.map((d) => ({ ...(d.data() as Omit<Tracker, 'id'>), id: d.id }));
      setTrackers(list.sort((a, b) => a.createdAt - b.createdAt));
    }, loadFailed),
    [uid, loadFailed],
  );
  useEffect(
    () => onSnapshot(query(store.daysRef(uid), where('date', '>=', from)), (snap) => {
      setDays(new Map(snap.docs.map((d) => [d.id, d.data() as Day])));
    }, loadFailed),
    [uid, from, loadFailed],
  );
  // Only a connection the server has confirmed counts. Listening to its shared data any
  // earlier can be refused by the rules, and a refused listener never recovers.
  useEffect(
    () => onSnapshot(store.pairsQuery(uid), { includeMetadataChanges: true }, (snap) => {
      const first = snap.docs.filter((d) => !d.metadata.hasPendingWrites).sort((a, b) => a.id.localeCompare(b.id))[0];
      const next = first ? { id: first.id, members: first.data().members as string[] } : null;
      // Metadata-only updates must not replace the object and restart effects.
      setPair((old) => (old?.id === next?.id ? old : next));
    }, loadFailed),
    [uid, loadFailed],
  );

  const pairId = pair?.id;
  const partnerUid = pair?.members.find((m) => m !== uid);
  const shareFrom = addDays(today, -(SHARE_DAYS - 1));

  // Live view of what the partner shares. Listeners stop when the pair goes away.
  useEffect(() => {
    setPartnerMember(null);
    setPartnerDays(new Map());
    if (!pairId || !partnerUid) return;
    const stops = [
      onSnapshot(store.memberRef(pairId, partnerUid), (snap) => {
        setPartnerMember(snap.exists() ? (snap.data() as { name: string; avatar?: Avatar }) : null);
      }, () => setPartnerMember(null)),
      onSnapshot(query(store.sharedDaysRef(pairId, partnerUid), where('date', '>=', shareFrom)), (snap) => {
        setPartnerDays(new Map(snap.docs.map((d) => [d.id, d.data() as SharedDay])));
      }, () => setPartnerDays(new Map())),
    ];
    return () => stops.forEach((stop) => stop());
  }, [pairId, partnerUid, shareFrom]);

  // What I have currently published, so only real differences are written.
  useEffect(() => {
    setMine(null);
    if (!pairId) return;
    return onSnapshot(query(store.sharedDaysRef(pairId, uid), where('date', '>=', shareFrom)), (snap) => {
      setMine(new Map(snap.docs.map((d) => [d.id, stableJson(d.data())])));
    }, () => setMine(null));
  }, [pairId, uid, shareFrom]);

  useEffect(() => {
    if (!pairId || deleting) return;
    run(store.saveMember(pairId, uid, profile.displayName, avatar));
    // Compared by value: every profile snapshot creates a new avatar object.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pairId, uid, profile.displayName, avatar.color, avatar.photo, deleting, run]);

  // Keep the partner's copy in step with my records and sharing choices.
  const sent = useRef(new Map<string, string>());
  useEffect(() => {
    if (!pairId || !mine || !days || !trackers || deleting) return;
    const timer = setTimeout(() => {
      for (let date = shareFrom; date <= today; date = addDays(date, 1)) {
        const summary = sharedSummary({
          date, today, day: days.get(date), days, trackers, share, goals, waterGoal: profile.preferences.waterGoalMl,
        });
        const next = summary ? stableJson(summary) : '';
        const key = `${pairId}/${date}`;
        if (next === (mine.get(date) ?? '') || (next && sent.current.get(key) === next)) continue;
        sent.current.set(key, next);
        const write = summary ? store.saveSharedDay(pairId, uid, summary) : store.removeSharedDay(pairId, uid, date);
        // A refused write is not retried, which would loop while a disconnect is in progress.
        write.catch(() => {});
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [pairId, mine, days, trackers, share, goals, profile.preferences.waterGoalMl, today, shareFrom, uid, deleting]);

  // Reminders work only while FitSync is open: there is no free push server.
  useEffect(() => {
    const timer = setInterval(() => {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const now = timeNow();
      const date = todayKey();
      for (const t of trackers ?? []) {
        const key = `fitsync-reminded-${t.id}-${date}`;
        if (t.reminder !== now || !isDue(t, date) || isDone(t, days?.get(date)?.entries?.[t.id])) continue;
        try {
          if (localStorage.getItem(key)) continue;
          localStorage.setItem(key, '1');
          new Notification('FitSync reminder', { body: t.name });
        } catch {
          // Some phone browsers do not allow notifications from an open page.
        }
      }
    }, 20_000);
    return () => clearInterval(timer);
  }, [trackers, days]);

  const needFrom = useCallback((date: string) => setFrom((current) => (date < current ? date : current)), []);

  const partner = useMemo<Partner | null>(
    () => (partnerUid ? { uid: partnerUid, name: partnerMember?.name ?? 'Your partner', avatar: partnerMember?.avatar, days: partnerDays } : null),
    [partnerUid, partnerMember, partnerDays],
  );

  const value: AppValue = {
    uid, profile, goals, share, avatar, today, pair, partner, needFrom, run, notice, setNotice,
    trackers: trackers ?? [],
    days: days ?? new Map(),
    loaded: trackers !== null && days !== null,
  };
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
