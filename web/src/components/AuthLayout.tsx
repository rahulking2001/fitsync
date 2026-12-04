import { Activity } from 'lucide-react';
import type { ReactNode } from 'react';

export function Brand() {
  return (
    <span className="brand">
      <Activity aria-hidden="true" />
      FitSync
    </span>
  );
}

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="centered">
      <section className="card auth-card">
        <Brand />
        <h1>{title}</h1>
        {children}
      </section>
    </main>
  );
}
