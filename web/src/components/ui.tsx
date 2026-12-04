import { X } from 'lucide-react';
import { useEffect, useRef, type FormEvent, type ReactNode } from 'react';
import type { Avatar as AvatarData } from '../lib/model';

export function Ring({ value, max, size = 96, label, children }: { value: number; max: number; size?: number; label: string; children?: ReactNode }) {
  const share = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div className="ring" style={{ width: size, height: size }} role="img" aria-label={`${label}: ${Math.round(share * 100)}%`}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r="43" className="ring-track" />
        {share > 0 && <circle cx="50" cy="50" r="43" className="ring-value" pathLength="100" strokeDasharray={`${share * 100} 100`} />}
      </svg>
      <span>{children ?? `${Math.round(share * 100)}%`}</span>
    </div>
  );
}

export const Meter = ({ value, max }: { value: number; max: number }) => (
  <div className="meter" aria-hidden="true"><i style={{ width: `${max > 0 ? Math.min(100, (value / max) * 100) : 0}%` }} /></div>
);

export function Avatar({ name, avatar, size = 36 }: { name: string; avatar?: AvatarData; size?: number }) {
  const style = { width: size, height: size, background: avatar?.color || '#ff453a', fontSize: size * 0.42 };
  return avatar?.photo ? <img className="avatar" style={style} src={avatar.photo} alt="" /> : (
    <span className="avatar" style={style} aria-hidden="true">{name.trim().charAt(0).toUpperCase()}</span>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="row between">
        <h2>{title}</h2>
        <button type="button" className="icon" onClick={onClose} aria-label="Close"><X /></button>
      </div>
      {children}
    </dialog>
  );
}

export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;

/** Reads a submitted form as plain strings and stops the page from reloading. */
export function onSubmit(handler: (values: Record<string, string>, form: HTMLFormElement) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    handler(Object.fromEntries(new FormData(form)) as Record<string, string>, form);
  };
}
