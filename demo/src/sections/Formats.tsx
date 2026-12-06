import { useMemo, useState } from 'react';
import { MoveRight } from 'lucide-react';
import { bridgeErrors } from 'form-error-bridge';
import * as fx from '../../../test/fixtures/payloads';
import { Code, MiniSummary } from '../ui';

const FORMATS = [
  { id: 'problem', name: 'RFC 9457', sub: 'Problem Details', payload: fx.problemDetails, note: 'JSON Pointer fragments like #/items/0/qty, with codes.' },
  { id: 'aspnet', name: 'ASP.NET Core', sub: 'ValidationProblemDetails', payload: fx.aspNetValidationProblem, note: 'Bracket paths and PascalCase. A one-line pathMap camelCases them.', camel: true },
  { id: 'jsonapi', name: 'JSON:API', sub: 'errors[].source', payload: fx.jsonApi, note: '/data/attributes is stripped. Errors without a source go to the form.' },
  { id: 'laravel', name: 'Laravel', sub: 'and Rails error bags', payload: fx.laravel, note: 'Dotted keys and several messages per field.' },
  { id: 'drf', name: 'Django REST', sub: 'Serializer.errors', payload: fx.drf, note: 'Nested objects and list positions become paths. non_field_errors go to the form.' },
  { id: 'fastapi', name: 'FastAPI', sub: 'Pydantic detail[]', payload: fx.fastApi, note: 'The loc "body" prefix is dropped. ctx becomes template params.' },
  { id: 'zod', name: 'Zod', sub: 'issues[]', payload: fx.zodIssues, note: 'Works with ZodError instances from tRPC or server actions, no Zod import needed.' },
  { id: 'zodflat', name: 'Zod', sub: 'flatten()', payload: fx.zodFlattened, note: 'formErrors and fieldErrors. Duplicate messages are removed.' },
] as const;

const camel = (p: string) => p.split('.').map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join('.');

export function Formats() {
  const [id, setId] = useState<(typeof FORMATS)[number]['id']>('problem');
  const f = FORMATS.find((x) => x.id === id)!;
  const result = useMemo(() => bridgeErrors(f.payload, 'camel' in f ? { pathMap: camel } : {}), [f]);

  return (
    <div className="formats">
      <div className="format-tabs" role="tablist" aria-label="Backend formats">
        {FORMATS.map((x) => (
          <button key={x.id} role="tab" type="button" aria-selected={x.id === id} className={`format-tab ${x.id === id ? 'is-on' : ''}`} onClick={() => setId(x.id)}>
            <span className="ft-name">{x.name}</span>
            <span className="ft-sub">{x.sub}</span>
          </button>
        ))}
      </div>
      <div className="format-stage">
        <div className="format-col">
          <p className="col-label">Response body</p>
          <pre className="code tall">{JSON.stringify(f.payload, null, 2)}</pre>
        </div>
        <div className="format-arrow" aria-hidden="true">
          <MoveRight size={40} strokeWidth={2.25} />
          <span><Code>{result.adapter}</Code></span>
        </div>
        <div className="format-col">
          <p className="col-label">What your form gets</p>
          <ul className="field-chips">
            {result.fieldOrder.map((p) => (
              <li key={p}>
                <Code>{p}</Code>
                <span>{result.fields[p].message}</span>
              </li>
            ))}
          </ul>
          <MiniSummary rows={result.summary.filter((r) => r.path === null)} />
          <p className="format-note">{f.note}</p>
        </div>
      </div>
    </div>
  );
}
