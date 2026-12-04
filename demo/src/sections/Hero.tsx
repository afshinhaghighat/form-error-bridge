import { CopyButton } from '../ui';

export function Hero() {
  return (
    <header className="hero">
      <div className="hero-copy">
        <p className="kicker">Open-source · TypeScript · React Hook Form</p>
        <h1>
          Server errors, <em>right where</em> people can fix them.
        </h1>
        <p className="hero-lede">
          <strong>form-error-bridge</strong> takes whatever your API sends back after a failed submit, whether that's Problem Details, JSON:API, Laravel, DRF, FastAPI or Zod, and turns it into inline messages, an accessible summary and focus on the first problem. You don't lose what the user typed.
        </p>
        <div className="install">
          <code>npm i form-error-bridge</code>
          <CopyButton text="npm i form-error-bridge" label="Copy command" />
        </div>
        <div className="hero-cta">
          <a className="btn primary" href="#playground">Try the playground</a>
          <a className="btn ghost" href="https://github.com/afshinhaghighat/form-error-bridge#readme">Read the docs</a>
        </div>
        <ul className="stats" aria-label="At a glance">
          <li><strong>8</strong> adapters, auto-detected</li>
          <li><strong>0</strong> runtime dependencies</li>
          <li><strong>≈5 kB</strong> gzipped core</li>
        </ul>
      </div>

      <div className="hero-art" aria-hidden="true">
        <div className="art-card art-json">
          <span className="art-tag">422 · application/problem+json</span>
          <pre>{`"errors": [{
  "pointer": "#/address/zip",
  "detail": "Must be 5 digits"
}, {
  "pointer": "#/coupon",
  "detail": "Coupon expired"
}]`}</pre>
        </div>
        <svg className="art-bridge" viewBox="0 0 220 90">
          <path className="bridge-arch" d="M10 70 Q110 -10 210 70" />
          <path className="bridge-deck" d="M4 70h212" />
          {[0.15, 0.3, 0.5, 0.7, 0.85].map((t) => {
            const x = 10 + 200 * t;
            const y = (1 - t) ** 2 * 70 + 2 * (1 - t) * t * -10 + t ** 2 * 70;
            return <path key={t} className="bridge-cable" d={`M${x} 70V${y + 2}`} />;
          })}
          <circle className="bridge-packet" r="5">
            <animateMotion dur="2.8s" repeatCount="indefinite" path="M10 70 Q110 -10 210 70" />
          </circle>
        </svg>
        <div className="art-card art-form">
          <div className="art-summary">
            <b>There is a problem</b>
            <span>ZIP code: Must be 5 digits</span>
            <span>Coupon: Coupon expired</span>
          </div>
          <label>ZIP code</label>
          <div className="art-input bad">1234</div>
          <small>Must be 5 digits</small>
        </div>
      </div>
    </header>
  );
}
