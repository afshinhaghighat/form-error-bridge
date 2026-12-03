const ITEMS = [
  {
    title: 'Announced, not hidden',
    body: 'The summary is a role="alert" live region, so screen readers read it as soon as it appears, wherever focus is.',
    art: (
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <rect x="8" y="12" width="104" height="48" rx="8" className="a-fill-soft" />
        <rect x="18" y="22" width="52" height="7" rx="3.5" className="a-fill-danger" />
        <rect x="18" y="36" width="80" height="5" rx="2.5" className="a-fill-ink" />
        <rect x="18" y="46" width="64" height="5" rx="2.5" className="a-fill-ink" />
        <path d="M96 20c6 4 6 14 0 18M102 15c10 7 10 21 0 28" className="a-stroke" />
      </svg>
    ),
  },
  {
    title: 'Tied to the input',
    body: 'aria-describedby points at the inline message and aria-invalid is set, so the error is read with the label every time.',
    art: (
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <rect x="10" y="14" width="100" height="18" rx="5" className="a-input" />
        <rect x="10" y="44" width="70" height="6" rx="3" className="a-fill-danger" />
        <path d="M24 32v8a4 4 0 0 0 4 4h4" className="a-stroke dashed" />
      </svg>
    ),
  },
  {
    title: 'Focus that goes forward',
    body: 'Focus lands on the first errored field in document order, not server order, or on the summary if you prefer.',
    art: (
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <rect x="10" y="8" width="100" height="14" rx="4" className="a-input" />
        <rect x="10" y="29" width="100" height="14" rx="4" className="a-input focus" />
        <rect x="10" y="50" width="100" height="14" rx="4" className="a-input" />
        <path d="M2 36h6" className="a-stroke" />
      </svg>
    ),
  },
  {
    title: 'Quiet when fixed',
    body: 'Editing a field clears only its own server error. Other errors stay, and nothing is announced while the user types.',
    art: (
      <svg viewBox="0 0 120 72" aria-hidden="true">
        <rect x="10" y="12" width="100" height="16" rx="5" className="a-input ok" />
        <path d="M94 20l4 4 8-8" className="a-stroke ok" />
        <rect x="10" y="40" width="100" height="16" rx="5" className="a-input bad" />
        <rect x="10" y="60" width="50" height="5" rx="2.5" className="a-fill-danger" />
      </svg>
    ),
  },
];

export function A11y() {
  return (
    <div className="a11y-grid">
      {ITEMS.map((i) => (
        <article key={i.title} className="a11y-card">
          {i.art}
          <h3>{i.title}</h3>
          <p>{i.body}</p>
        </article>
      ))}
    </div>
  );
}
