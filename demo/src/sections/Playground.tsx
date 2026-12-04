import { useEffect, useRef, useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { ErrorSummary, FieldError, useFormErrorBridge, type BridgeResult } from 'form-error-bridge/react-hook-form';
import { BACKENDS, submitOrder, type Backend, type ServerOptions, type ServerResponse, type Values } from '../server';
import { Code } from '../ui';

const invalidValues: Values = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  address: { street: '12 Analytical Row', zip: '1234' },
  items: [
    { sku: 'A-1', qty: 2 },
    { sku: 'Z-9', qty: 0 },
  ],
};

const validValues: Values = {
  name: 'Grace Hopper',
  email: 'grace@example.com',
  address: { street: '1 Compiler Way', zip: '10001' },
  items: [{ sku: 'B-7', qty: 1 }],
};

type Extras = Omit<ServerOptions, 'backend'>;

const SCENARIOS: { id: string; label: string; blurb: string; values: Values; extras: Extras }[] = [
  {
    id: 'nested',
    label: 'Nested + unknown field',
    blurb: 'Errors deep in the address and the items list, plus a coupon field this form never rendered.',
    values: invalidValues,
    extras: { unknownField: true, formLevel: false, brokenGateway: false },
  },
  {
    id: 'repeated',
    label: 'Two errors, one field',
    blurb: 'The name breaks two server rules at once. Both stay readable, with no duplicates.',
    values: { ...validValues, name: '7' },
    extras: { unknownField: false, formLevel: false, brokenGateway: false },
  },
  {
    id: 'outage',
    label: 'Form-level failure',
    blurb: 'Every field is fine, but the payment provider is down. The message lands in the summary.',
    values: validValues,
    extras: { unknownField: false, formLevel: true, brokenGateway: false },
  },
  {
    id: 'gateway',
    label: '502 HTML page',
    blurb: 'The proxy answers with HTML instead of JSON. The user still gets a safe, clear message.',
    values: validValues,
    extras: { unknownField: false, formLevel: false, brokenGateway: true },
  },
  {
    id: 'valid',
    label: 'All clear',
    blurb: 'Everything passes, so the order is created and old errors disappear.',
    values: validValues,
    extras: { unknownField: false, formLevel: false, brokenGateway: false },
  },
];

const labels: Record<string, string> = {
  name: 'Full name',
  email: 'Email',
  'address.street': 'Street',
  'address.zip': 'ZIP code',
};

const labelFor = (path: string) => {
  if (labels[path]) return labels[path];
  const m = /^items\.(\d+)\.(sku|qty)$/.exec(path);
  return m ? `Item ${Number(m[1]) + 1} ${m[2] === 'sku' ? 'SKU' : 'quantity'}` : undefined;
};

interface LogLine {
  id: number;
  kind: 'alert' | 'focus' | 'status';
  text: string;
}

export function Playground() {
  const form = useForm<Values>({ defaultValues: invalidValues });
  const items = useFieldArray({ control: form.control, name: 'items' });
  const formRef = useRef<HTMLFormElement>(null);

  const [backend, setBackend] = useState<Backend>('problem-details');
  const [extras, setExtras] = useState<Extras>(SCENARIOS[0].extras);
  const [scenario, setScenario] = useState('nested');
  const [useServerMessages, setUseServerMessages] = useState(true);
  const [focus, setFocus] = useState<'field' | 'summary'>('field');
  const [response, setResponse] = useState<ServerResponse | null>(null);
  const [result, setResult] = useState<BridgeResult | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [tab, setTab] = useState<'response' | 'normalized'>('response');
  const [log, setLog] = useState<LogLine[]>([]);
  const logId = useRef(0);

  const pushLog = (kind: LogLine['kind'], text: string) =>
    setLog((l) => [{ id: ++logId.current, kind, text }, ...l].slice(0, 30));

  const errors = useFormErrorBridge(form, {
    labels: labelFor,
    useServerMessages,
    messages: useServerMessages
      ? undefined
      : { taken: '{label} is already registered.', out_of_stock: 'Sorry, {label} is out of stock.', expired: 'That coupon has expired.' },
    fallbackMessage: 'Please check {label}.',
    focus,
  });

  // A tiny "screen reader": logs what an assistive technology would announce.
  useEffect(() => {
    const el = formRef.current;
    if (!el) return;
    const onFocus = (e: FocusEvent) => window.setTimeout(() => describe(e.target as HTMLElement), 40);
    const describe = (t: HTMLElement) => {
      if (t.getAttribute('role') === 'alert') {
        pushLog('focus', `Focus on summary: "${t.querySelector('h3')?.textContent ?? ''}"`);
        return;
      }
      if (!(t instanceof HTMLInputElement)) return;
      const label = t.labels?.[0]?.textContent ?? t.name;
      const invalid = t.getAttribute('aria-invalid') === 'true';
      const desc = (t.getAttribute('aria-describedby') ?? '')
        .split(' ')
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
      pushLog('focus', `${label}, edit text${invalid ? ', invalid entry' : ''}${desc ? `. ${desc}` : ''}`);
    };
    el.addEventListener('focusin', onFocus);
    return () => el.removeEventListener('focusin', onFocus);
  }, []);

  const send = async (values: Values, opts: Extras) => {
    setSaved(null);
    const res = await submitOrder(values, { backend, ...opts });
    setResponse(res);
    if (res.ok) {
      errors.clear();
      setResult(null);
      setSaved((res.body as { id: string }).id);
      pushLog('status', `Status: Order ${(res.body as { id: string }).id} created.`);
    } else {
      // Announcement first, so the log reads in the order a screen reader speaks.
      const r = errors.apply(res.body);
      setResult(r);
      pushLog('alert', `Alert: There is a problem. ${r.summary.length} ${r.summary.length === 1 ? 'item' : 'items'}: ${r.summary.map((s) => s.message).join(' · ')}`);
    }
  };

  const onSubmit = form.handleSubmit((values) => send(values, extras));

  const runScenario = (id: string) => {
    const s = SCENARIOS.find((x) => x.id === id)!;
    setScenario(id);
    setExtras(s.extras);
    errors.clear();
    form.reset(s.values);
    setResponse(null);
    setResult(null);
    setSaved(null);
    void form.handleSubmit((values) => send(values, s.extras))();
  };

  const current = SCENARIOS.find((s) => s.id === scenario)!;
  const field = (name: string) => errors.fieldProps(name);
  const toggle = (key: keyof Extras) => (e: React.ChangeEvent<HTMLInputElement>) => setExtras((x) => ({ ...x, [key]: e.target.checked }));

  return (
    <div className="playground">
      <div className="pg-rail">
        <div className="panel">
          <p className="panel-kicker">1 · Pick a backend</p>
          <div className="backend-list" role="radiogroup" aria-label="Backend error format">
            {BACKENDS.map((b) => (
              <label key={b.id} className={`backend ${backend === b.id ? 'is-on' : ''}`}>
                <input type="radio" name="backend" value={b.id} checked={backend === b.id} onChange={() => setBackend(b.id)} />
                <span>
                  <span className="backend-name">{b.label}</span>
                  <span className="backend-hint">{b.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </div>

        <div className="panel">
          <p className="panel-kicker">2 · Run a scenario</p>
          <div className="chips">
            {SCENARIOS.map((s) => (
              <button key={s.id} type="button" className={`chip ${scenario === s.id ? 'is-on' : ''}`} onClick={() => runScenario(s.id)}>
                {s.label}
              </button>
            ))}
          </div>
          <p className="scenario-blurb">{current.blurb}</p>
          <details className="tweaks">
            <summary>Fine-tune the response</summary>
            <label className="check"><input type="checkbox" checked={extras.unknownField} onChange={toggle('unknownField')} /> Error for an unrendered field (<code>coupon</code>)</label>
            <label className="check"><input type="checkbox" checked={extras.formLevel} onChange={toggle('formLevel')} /> Form-level error</label>
            <label className="check"><input type="checkbox" checked={extras.brokenGateway} onChange={toggle('brokenGateway')} /> Answer with a 502 HTML page</label>
            <label className="check"><input type="checkbox" checked={useServerMessages} onChange={(e) => setUseServerMessages(e.target.checked)} /> Trust server text (off: your copy + safe fallback)</label>
            <label className="check select">
              Focus after submit
              <select value={focus} onChange={(e) => setFocus(e.target.value as 'field' | 'summary')}>
                <option value="field">First errored field</option>
                <option value="summary">Error summary</option>
              </select>
            </label>
          </details>
        </div>
      </div>

      <form ref={formRef} className="sheet" onSubmit={onSubmit} noValidate aria-labelledby="checkout-title">
        <div className="sheet-head">
          <div>
            <p className="panel-kicker">3 · Fix it like a user would</p>
            <h3 id="checkout-title" className="sheet-title">Checkout</h3>
          </div>
          <span className="pill">POST /api/orders</span>
        </div>

        <ErrorSummary bridge={errors} className="summary" headingAs="h3" />

        {saved && (
          <p className="success" role="status">
            <strong>Order placed.</strong> <Code>{saved}</Code> was created and every old error is gone.
          </p>
        )}

        <div className="row">
          <div className="field">
            <label htmlFor="pg-name">Full name</label>
            <input id="pg-name" autoComplete="name" {...form.register('name')} {...field('name')} />
            <FieldError bridge={errors} name="name" className="error" />
          </div>
          <div className="field">
            <label htmlFor="pg-email">Email</label>
            <input id="pg-email" type="email" autoComplete="email" {...form.register('email')} {...field('email')} />
            <FieldError bridge={errors} name="email" className="error" />
          </div>
        </div>

        <fieldset className="group">
          <legend>Shipping address</legend>
          <div className="row">
            <div className="field grow">
              <label htmlFor="pg-street">Street</label>
              <input id="pg-street" autoComplete="street-address" {...form.register('address.street')} {...field('address.street')} />
              <FieldError bridge={errors} name="address.street" className="error" />
            </div>
            <div className="field narrow">
              <label htmlFor="pg-zip">ZIP code</label>
              <input id="pg-zip" inputMode="numeric" autoComplete="postal-code" {...form.register('address.zip')} {...field('address.zip')} />
              <FieldError bridge={errors} name="address.zip" className="error" />
            </div>
          </div>
        </fieldset>

        <fieldset className="group">
          <legend>Items</legend>
          {items.fields.map((f, i) => (
            <div className="row item" key={f.id}>
              <div className="field grow">
                <label htmlFor={`pg-sku-${i}`}>Item {i + 1} SKU</label>
                <input id={`pg-sku-${i}`} {...form.register(`items.${i}.sku`)} {...field(`items.${i}.sku`)} />
                <FieldError bridge={errors} name={`items.${i}.sku`} className="error" />
              </div>
              <div className="field narrow">
                <label htmlFor={`pg-qty-${i}`}>Quantity</label>
                <input id={`pg-qty-${i}`} type="number" {...form.register(`items.${i}.qty`, { valueAsNumber: true })} {...field(`items.${i}.qty`)} />
                <FieldError bridge={errors} name={`items.${i}.qty`} className="error" />
              </div>
              <button type="button" className="btn ghost small remove" onClick={() => items.remove(i)} aria-label={`Remove item ${i + 1}`}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" className="btn ghost small" onClick={() => items.append({ sku: '', qty: 1 })}>
            + Add item
          </button>
        </fieldset>

        <p className="hint">
          Server rules: <Code>ada@example.com</Code> is taken, ZIP is 5 digits, SKU <Code>Z-9</Code> is out of stock, quantity 1–99, names have no digits.
        </p>

        <div className="actions">
          <button type="submit" className="btn primary" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting ? <span className="spinner" aria-hidden="true" /> : null}
            {form.formState.isSubmitting ? 'Placing order…' : 'Place order'}
          </button>
          <button type="button" className="btn ghost" onClick={() => { form.reset(invalidValues); errors.clear(); setResponse(null); setResult(null); setSaved(null); setLog([]); }}>
            Reset
          </button>
        </div>
      </form>

      <div className="pg-side">
        <div className="panel inspector">
          <div className="tabs" role="tablist" aria-label="Inspector">
            <button role="tab" type="button" aria-selected={tab === 'response'} className={tab === 'response' ? 'is-on' : ''} onClick={() => setTab('response')}>
              Server said
            </button>
            <button role="tab" type="button" aria-selected={tab === 'normalized'} className={tab === 'normalized' ? 'is-on' : ''} onClick={() => setTab('normalized')}>
              Bridge made
            </button>
          </div>
          {tab === 'response' ? (
            response ? (
              <>
                <p className="meta">
                  <span className={`status s${String(response.status)[0]}`}>{response.status}</span> <Code>{response.contentType}</Code>
                </p>
                <pre className="code">{typeof response.body === 'string' ? response.body : JSON.stringify(response.body, null, 2)}</pre>
              </>
            ) : (
              <p className="empty">Submit the form or run a scenario to see the raw payload.</p>
            )
          ) : result ? (
            <>
              <p className="meta">
                adapter <Code>{result.adapter ?? 'none → fallback'}</Code> · focus <Code>{result.firstPath ?? '—'}</Code>
              </p>
              <pre className="code">
                {JSON.stringify(
                  {
                    fields: Object.fromEntries(Object.entries(result.fields).map(([k, v]) => [k, v.messages.length > 1 ? v.messages : v.message])),
                    form: result.form.map((f) => f.message),
                  },
                  null,
                  2,
                )}
              </pre>
            </>
          ) : (
            <p className="empty">The normalized result appears here.</p>
          )}
        </div>

        <div className="panel sr">
          <p className="panel-kicker">
            <span className="dot" aria-hidden="true" /> Screen reader view
          </p>
          {log.length === 0 ? (
            <p className="empty">What assistive tech announces shows up here: the alert, then each field as focus moves.</p>
          ) : (
            <ol className="sr-log" aria-label="Announcements, newest first">
              {log.map((l) => (
                <li key={l.id} className={`sr-${l.kind}`}>
                  <span className="sr-kind">{l.kind}</span>
                  {l.text}
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </div>
  );
}
