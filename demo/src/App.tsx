import { A11y } from './sections/A11y';
import { Formats } from './sections/Formats';
import { Hero } from './sections/Hero';
import { PathLab } from './sections/PathLab';
import { PayloadLab } from './sections/PayloadLab';
import { Playground } from './sections/Playground';
import { Usage } from './sections/Usage';
import { Section } from './ui';

const REPO = 'https://github.com/afshinhaghighat/form-error-bridge';

export function App() {
  return (
    <>
      <a className="skip" href="#playground">Skip to the playground</a>
      <nav className="topbar" aria-label="Main">
        <a className="brand" href="#top">
          <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 23 Q16 4 29 23" /><path d="M2 23h28" /></svg>
          form-error-bridge
        </a>
        <div className="nav-links">
          <a href="#playground">Playground</a>
          <a href="#formats">Formats</a>
          <a href="#paths">Paths</a>
          <a href="#lab">Payload lab</a>
          <a href="#a11y">Accessibility</a>
          <a className="gh" href={REPO}>GitHub</a>
        </div>
      </nav>

      <main id="top" className="wrap">
        <Hero />

        <Section
          id="playground"
          kicker="01 · Playground"
          title="One form, six backends"
          lede="A fake server validates with Zod and answers in the format you pick. Run a scenario, then fix fields one at a time. Only the field you edit loses its error. The screen reader view shows what assistive tech would announce."
        >
          <Playground />
        </Section>

        <Section id="formats" kicker="02 · Adapters" title="Every common error format, detected automatically" lede="Each adapter has a strict check, and the first match wins. These are real response bodies from each ecosystem and what they become.">
          <Formats />
        </Section>

        <Section id="paths" kicker="03 · Paths" title="Seven notations, one path" lede="JSON Pointer, brackets, PHP params, JSONPath, segment arrays: whatever the server sends, it becomes the dotted path React Hook Form uses.">
          <PathLab />
        </Section>

        <Section id="lab" kicker="04 · Payload lab" title="Paste a real response and see what happens" lede="Try the options live: which fields the form renders, your own copy per error code, whether to trust server text, and the fallback for unknown codes.">
          <PayloadLab />
        </Section>

        <Section id="a11y" kicker="05 · Accessibility" title="Built for keyboards and screen readers first" lede="The defaults follow the GOV.UK error summary pattern and WCAG 3.3.1 and 3.3.3, so you don't have to rebuild them on every form.">
          <A11y />
        </Section>

        <Section id="usage" kicker="06 · Usage" title="About twenty lines to wire it up">
          <Usage />
        </Section>
      </main>

      <footer className="footer">
        <div className="wrap footer-inner">
          <p>
            <strong>form-error-bridge</strong> · MIT licensed · made by <a href="https://afshin.dev">Afshin Haghighatnia</a>
          </p>
          <p>
            <a href={REPO}>Source</a> · <a href={`${REPO}/blob/main/docs/reference.md`}>Reference</a> · <a href="https://www.npmjs.com/package/form-error-bridge">npm</a> · <a href={`${REPO}/blob/main/CHANGELOG.md`}>Changelog</a> · Icons by <a href="https://lucide.dev">Lucide</a>
          </p>
        </div>
      </footer>
    </>
  );
}
