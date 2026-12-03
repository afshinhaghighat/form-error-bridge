import { useMemo, useState } from 'react';
import { bridgeErrors, type BridgeOptions, type MessageResolver } from 'form-error-bridge';
import * as fx from '../../../test/fixtures/payloads';
import { Code, MiniSummary } from '../ui';

const PRESETS: Record<string, unknown> = {
  'Problem Details': fx.nestedAndUnknown,
  Laravel: fx.laravel,
  DRF: fx.drf,
  FastAPI: fx.fastApi,
  'HTML error page': '<html><body><h1>500 Internal Server Error</h1></body></html>',
};

const pretty = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v, null, 2));

export function PayloadLab() {
  const [body, setBody] = useState(pretty(fx.nestedAndUnknown));
  const [rendered, setRendered] = useState('name, email, address.zip, items, password');
  const [trustServer, setTrustServer] = useState(true);
  const [messages, setMessages] = useState('{\n  "invalid_zip": "Enter a 5-digit ZIP code.",\n  "too_small": "{label} must be at least {ge}."\n}');
  const [fallback, setFallback] = useState('Please check {label}.');

  const { result, bodyError, msgError } = useMemo(() => {
    let payload: unknown = body;
    let bodyError: string | null = null;
    try {
      payload = JSON.parse(body);
    } catch {
      bodyError = body.trim().startsWith('{') || body.trim().startsWith('[') ? 'Not valid JSON, so it is treated as a text body.' : null;
    }
    let parsedMessages: Record<string, MessageResolver> | undefined;
    let msgError: string | null = null;
    try {
      parsedMessages = messages.trim() ? (JSON.parse(messages) as Record<string, string>) : undefined;
    } catch {
      msgError = 'Message map is not valid JSON, so it is ignored.';
    }
    const known = rendered.split(',').map((s) => s.trim()).filter(Boolean);
    const options: BridgeOptions = {
      isKnownField: known.length ? (p) => known.includes(p) : undefined,
      useServerMessages: trustServer,
      messages: parsedMessages,
      fallbackMessage: fallback || undefined,
    };
    return { result: bridgeErrors(payload, options), bodyError, msgError };
  }, [body, rendered, trustServer, messages, fallback]);

  return (
    <div className="payload-lab">
      <div className="pl-inputs">
        <div className="chips">
          {Object.entries(PRESETS).map(([name, p]) => (
            <button key={name} type="button" className="chip" onClick={() => setBody(pretty(p))}>
              {name}
            </button>
          ))}
        </div>
        <label className="area">
          <span>Response body. Paste anything.</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} spellCheck={false} rows={14} />
          {bodyError && <span className="warn">{bodyError}</span>}
        </label>
        <div className="row">
          <label className="area grow">
            <span>Fields your form renders (<Code>isKnownField</Code>)</span>
            <input value={rendered} onChange={(e) => setRendered(e.target.value)} spellCheck={false} />
          </label>
        </div>
        <label className="area">
          <span>Your copy per code (<Code>messages</Code>)</span>
          <textarea value={messages} onChange={(e) => setMessages(e.target.value)} spellCheck={false} rows={4} />
          {msgError && <span className="warn">{msgError}</span>}
        </label>
        <div className="row">
          <label className="area grow">
            <span>Fallback for unknown codes</span>
            <input value={fallback} onChange={(e) => setFallback(e.target.value)} />
          </label>
          <label className="check toggle">
            <input type="checkbox" checked={trustServer} onChange={(e) => setTrustServer(e.target.checked)} />
            <span>Trust server text</span>
          </label>
        </div>
      </div>

      <div className="pl-output">
        <div className="badges">
          <span className="badge">adapter: {result.adapter ?? 'none → fallback'}</span>
          <span className="badge">{result.fieldOrder.length} field{result.fieldOrder.length === 1 ? '' : 's'}</span>
          <span className="badge">{result.form.length} form-level</span>
          <span className="badge">focus → {result.firstPath ?? '—'}</span>
        </div>
        <MiniSummary rows={result.summary} />
        {result.fieldOrder.length > 0 && (
          <table className="fields-table">
            <thead>
              <tr>
                <th scope="col">Field</th>
                <th scope="col">Message</th>
                <th scope="col">Codes</th>
              </tr>
            </thead>
            <tbody>
              {result.fieldOrder.map((p) => {
                const f = result.fields[p];
                return (
                  <tr key={p}>
                    <td>
                      <Code>{p}</Code>
                      {f.sourcePaths.some((s) => s !== p) && <span className="via">from {f.sourcePaths.join(', ')}</span>}
                    </td>
                    <td>{f.message}</td>
                    <td className="mono small">{f.codes.join(', ')}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <details className="raw">
          <summary>Full BridgeResult</summary>
          <pre className="code">{JSON.stringify(result, null, 2)}</pre>
        </details>
      </div>
    </div>
  );
}
