import { useState } from 'react';
import { humanizePath, normalizePath, pathSegments, toJsonPointer } from 'form-error-bridge';
import { Code } from '../ui';

const EXAMPLES = ['/items/0/qty', '#/items/0/qty', 'items[0].qty', 'items[0][qty]', '$.items[0].qty', 'shipping.postal_code', 'meta["x.y"].z', '/a~1b/c~0d', 'non_field_errors'];

export function PathLab() {
  const [input, setInput] = useState('/items/0/qty');
  const normalized = normalizePath(input);
  const segments = pathSegments(input);
  const formLevel = normalized === null || ['non_field_errors', '__all__', 'base', 'form', 'root', '_form', '_root', '_schema'].includes(normalized);

  return (
    <div className="lab">
      <label className="lab-input">
        <span>Server path</span>
        <input value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" />
      </label>
      <div className="chips">
        {EXAMPLES.map((e) => (
          <button key={e} type="button" className={`chip mono ${e === input ? 'is-on' : ''}`} onClick={() => setInput(e)}>
            {e}
          </button>
        ))}
      </div>
      <div className="lab-out">
        <div className="out-card">
          <p className="col-label">Segments</p>
          <div className="segments">
            {segments.length ? segments.map((s, i) => <span key={i} className={/^\d+$/.test(s) ? 'seg idx' : 'seg'}>{s}</span>) : <span className="muted">none</span>}
          </div>
        </div>
        <div className="out-card">
          <p className="col-label">React Hook Form path</p>
          <p className="big-code">{formLevel ? <span className="muted">whole form</span> : normalized}</p>
        </div>
        <div className="out-card">
          <p className="col-label">JSON Pointer</p>
          <p className="big-code">{toJsonPointer(normalized) || <span className="muted">""</span>}</p>
        </div>
        <div className="out-card">
          <p className="col-label">Summary label</p>
          <p className="big-code serif">{formLevel ? 'Form' : humanizePath(normalized!)}</p>
        </div>
      </div>
      <p className="hint">
        Paths the form doesn't render move up to the nearest rendered ancestor, so <Code>items.3</Code> lands on the <Code>items</Code> field array. Anything else becomes a labelled summary row.
      </p>
    </div>
  );
}
