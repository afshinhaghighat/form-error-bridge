import { useState, type ReactNode } from 'react';

export function Code({ children }: { children: ReactNode }) {
  return <code className="inline-code">{children}</code>;
}

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 1400);
        } catch {
          /* clipboard blocked */
        }
      }}
      aria-label={done ? 'Copied' : label}
    >
      {done ? 'Copied' : 'Copy'}
    </button>
  );
}

export function Section({ id, kicker, title, lede, children }: { id: string; kicker: string; title: ReactNode; lede?: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="section" aria-labelledby={`${id}-title`}>
      <header className="section-head">
        <p className="kicker">{kicker}</p>
        <h2 id={`${id}-title`}>{title}</h2>
        {lede && <p className="lede">{lede}</p>}
      </header>
      {children}
    </section>
  );
}

/** Renders a BridgeResult-like summary the same way the real ErrorSummary looks. */
export function MiniSummary({ rows }: { rows: { key: string; path: string | null; message: string }[] }) {
  if (rows.length === 0) return <p className="empty">No errors.</p>;
  return (
    <div className="summary mini" aria-hidden="true">
      <p className="summary-title">There is a problem</p>
      <ul>
        {rows.map((r) => (
          <li key={r.key} className={r.path ? 'is-field' : 'is-form'}>
            {r.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
