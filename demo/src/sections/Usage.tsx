import { CopyButton } from '../ui';

const SNIPPET = `import { useForm } from 'react-hook-form';
import {
  useFormErrorBridge, ErrorSummary, FieldError, readErrorBody,
} from 'form-error-bridge/react-hook-form';

export function Signup() {
  const form = useForm({ defaultValues: { email: '' } });
  const errors = useFormErrorBridge(form, {
    messages: { taken: '{label} is already registered.' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const res = await fetch('/api/signup', { method: 'POST', body: JSON.stringify(values) });
    if (!res.ok) errors.apply(await readErrorBody(res));
  });

  return (
    <form onSubmit={onSubmit} noValidate>
      <ErrorSummary bridge={errors} />
      <label htmlFor="email">Email</label>
      <input id="email" {...form.register('email')} {...errors.fieldProps('email')} />
      <FieldError bridge={errors} name="email" />
      <button>Sign up</button>
    </form>
  );
}`;

const CORE = `import { bridgeErrors } from 'form-error-bridge';

const result = bridgeErrors(await res.json(), {
  isKnownField: (path) => form.elements.namedItem(path) !== null,
});

result.fields;    // { "address.zip": { message, messages, codes } }
result.form;      // [{ path: "coupon", message: "Coupon: Coupon expired" }]
result.firstPath; // "address.zip"`;

export function Usage() {
  return (
    <div className="usage">
      <figure className="snippet">
        <figcaption>
          <span>React Hook Form</span>
          <CopyButton text={SNIPPET} label="Copy code" />
        </figcaption>
        <pre className="code">{SNIPPET}</pre>
      </figure>
      <div className="usage-side">
        <figure className="snippet">
          <figcaption>
            <span>Any framework, using the core API</span>
            <CopyButton text={CORE} label="Copy code" />
          </figcaption>
          <pre className="code">{CORE}</pre>
        </figure>
        <ul className="ticks">
          <li>Works with Vue, Svelte, Angular or plain DOM through the core API</li>
          <li>ESM and CJS builds, with types included</li>
          <li>Write a custom adapter in about 5 lines with <code className="inline-code">defineAdapter</code></li>
          <li>The same <code className="inline-code">type: "server"</code> errors you already know from RHF</li>
        </ul>
      </div>
    </div>
  );
}
