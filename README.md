# form-error-bridge

[![CI](https://github.com/afshinhaghighat/form-error-bridge/actions/workflows/ci.yml/badge.svg)](https://github.com/afshinhaghighat/form-error-bridge/actions/workflows/ci.yml)
[![License](https://img.shields.io/github/license/afshinhaghighat/form-error-bridge)](./LICENSE)
[![Live demo](https://img.shields.io/badge/demo-live-e11d48)](https://afshinhaghighat.github.io/form-error-bridge/)

**Turn API validation errors into accessible inline field messages and an error summary.**

Your backend already validates. `form-error-bridge` takes whatever error body it sends back (RFC 9457 Problem Details, JSON:API, Laravel, Rails, Django REST Framework, FastAPI, Zod, or your own format) and maps it onto the form the user is looking at. The user gets a message next to each field, a summary they can jump from, and focus on the first problem. You don't lose what they typed.

**[Live demo →](https://afshinhaghighat.github.io/form-error-bridge/)** In the demo you can try a checkout form against six simulated backends, see a screen reader view of what gets announced, browse every adapter with real response bodies, test path notations in a playground, and paste your own API responses into the payload lab.

[![The form-error-bridge demo site: "Server errors, right where people can fix them", with a 422 response flowing over a bridge into a form that shows an error summary and an inline ZIP code error](https://raw.githubusercontent.com/afshinhaghighat/form-error-bridge/main/docs/assets/hero.png)](https://afshinhaghighat.github.io/form-error-bridge/)

<details>
<summary>Screenshot of the playground</summary>

[![The playground: a backend picker and scenarios, a checkout form with an error summary and inline errors, the raw server response, and a screen reader log. Email was just corrected, so only its error is gone.](https://raw.githubusercontent.com/afshinhaghighat/form-error-bridge/main/docs/assets/demo.png)](https://afshinhaghighat.github.io/form-error-bridge/#playground)

</details>

## Why

Most forms handle client-side validation well and server-side validation badly. A 422 comes back, and the app shows a toast that says "Validation failed", or dumps `items[0].qty must be >= 1` at the top of the page. Every team writes its own glue to map server errors onto fields, and that glue usually misses the hard parts:

- **Paths come in many notations.** `/items/0/qty`, `items[0].qty`, `items.0.qty`, `items[0][qty]`, `["items", 0, "qty"]` and `$.items[0].qty` all point at the same input.
- **Some errors don't match any input.** The server rejects a field the form doesn't render, or the whole request. Those errors still need to reach the user.
- **One field can have several errors.** They should stay readable, without repeats.
- **Stale errors.** When the user fixes one field, its message should go away. The other fields should keep theirs.
- **Accessibility.** Messages need `aria-describedby`, the summary needs to be announced, and focus has to move somewhere useful.

This library handles all of that. The core has no dependencies and works with any framework. There is also a first-class [React Hook Form](https://react-hook-form.com) integration.

## Features

- **8 built-in adapters**, detected automatically: RFC 9457 / RFC 7807 Problem Details (including ASP.NET `ValidationProblemDetails`), JSON:API, Laravel and Rails error bags, Django REST Framework (nested and list fields), FastAPI / Pydantic, Zod (`ZodError` and `flatten()`), plus a plain `{ message }` envelope. You can add your own with `defineAdapter`.
- **One path format out.** Every notation is normalized to `items.0.qty`, which is what React Hook Form uses.
- **Unknown fields are never dropped.** An error for a child path the form doesn't render moves up to the nearest rendered ancestor. Anything else becomes a labelled summary row, like "Coupon: This coupon has expired."
- **Message control.** Map error codes to your own copy with `{label}` and `{param}` templates. You can choose to trust server text or not, and a safe fallback covers unknown codes and unrecognized responses (HTML error pages, empty bodies).
- **Accessible by default.** `aria-invalid` and `aria-describedby` wiring, a `role="alert"` summary with links that jump to each field, and focus on the first errored field in document order (or on the summary, if you prefer).
- **Clears stale errors precisely.** Editing a field clears only that field's server error. A new response replaces the previous one.
- **Small and typed.** Tree-shakeable ESM and CJS builds with full TypeScript types. The core has zero runtime dependencies.

## Install

```bash
npm install form-error-bridge
# or
pnpm add form-error-bridge
yarn add form-error-bridge
```

The core (`form-error-bridge`) has no dependencies. The React integration (`form-error-bridge/react-hook-form`) uses the `react` (18 or newer) and `react-hook-form` (7.40 or newer) versions you already have. Both are optional peer dependencies.

## Quick start: React Hook Form

```tsx
import { useForm } from 'react-hook-form';
import { useFormErrorBridge, ErrorSummary, FieldError, readErrorBody } from 'form-error-bridge/react-hook-form';

type Values = { email: string; address: { zip: string } };

export function SignupForm() {
  const form = useForm<Values>({ defaultValues: { email: '', address: { zip: '' } } });
  const errors = useFormErrorBridge(form, {
    labels: { 'address.zip': 'ZIP code' },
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

      <label htmlFor="zip">ZIP code</label>
      <input id="zip" {...form.register('address.zip')} {...errors.fieldProps('address.zip')} />
      <FieldError bridge={errors} name="address.zip" />

      <button type="submit">Sign up</button>
    </form>
  );
}
```

Suppose the server answers with this body:

```json
{
  "type": "https://api.example.com/problems/validation",
  "title": "Your request is not valid.",
  "status": 422,
  "errors": [
    { "pointer": "#/email", "detail": "exists", "code": "taken" },
    { "pointer": "#/address/zip", "detail": "ZIP code must be 5 digits." },
    { "pointer": "#/coupon", "detail": "This coupon has expired." }
  ]
}
```

The user then sees:

- A summary that is announced by screen readers:
  - **Email: Email is already registered.** (a link that focuses the field)
  - **ZIP code: ZIP code must be 5 digits.** (a link)
  - Coupon: This coupon has expired. (plain text, because the form has no coupon field)
- Inline messages under Email and ZIP code, connected with `aria-describedby`, and `aria-invalid="true"` on both inputs.
- Focus on the Email input.
- Every value they typed, unchanged.

When they edit Email, its message and its summary row go away, and the ZIP code error stays.

## Quick start: any framework (core API)

```js
import { bridgeErrors } from 'form-error-bridge';

const result = bridgeErrors(await response.json(), {
  isKnownField: (path) => document.getElementsByName(path).length > 0,
});

result.fields;    // { "email": { message, messages, codes, ... }, "address.zip": { ... } }
result.form;      // [{ path: "coupon", message: "Coupon: This coupon has expired." }]
result.summary;   // ordered rows for an error summary
result.firstPath; // "email": the field to focus
```

### Runnable example

```bash
git clone https://github.com/afshinhaghighat/form-error-bridge.git
cd form-error-bridge
npm install
npm run build
node examples/basic.mjs
```

Expected output:

```text
adapter:    laravel
first focus: email
field email        The email field must be a valid email address.
field items.0.qty  The quantity must be at least 1.
field password     Must be at least 8 characters. Must contain a number.
form        Coupon: This coupon has expired.
```

## How it works

```text
 server body ──► adapter ──► RawError[] ──► normalize path ──► known field?
  (any format)   (auto-detected)  {path, code,      items[0].qty      │ yes ─► fields["items.0.qty"]
                                   message}        → items.0.qty     │ ancestor ─► fields["items"]
                                                                      │ no ─► form[] "Label: message"
                                                  resolve message: messages[code] → server text → fallback
```

1. **Detect.** Each adapter has a strict `match(payload)` check. The first match wins. Adapters are tried strictest first, and the loose DRF shape comes last.
2. **Extract.** The adapter flattens the body into `{ path, code, message, params }` records.
3. **Normalize.** Every path notation becomes dotted segments. Form-level keys like `non_field_errors`, `__all__` and `base` become `null`, which means the whole form. `pathMap` renames server field names to form field names.
4. **Attach.** If the form renders the path, the error is attached to that field. If not, it moves to the nearest rendered ancestor (for example `items.0` goes to the `items` field array). If neither exists, it becomes a labelled form-level row.
5. **Resolve text.** Messages come from `messages[code]` first, then the server's text (unless `useServerMessages: false`), then `fallbackMessage`. Duplicates are removed, and several messages are joined as sentences.
6. **Present.** The React Hook Form layer calls `setError(path, { type: 'server' })`, writes form-level errors to `root.server`, focuses the first errored field, and keeps the summary in sync as fields are fixed.

## Documentation

- **[Reference](docs/reference.md)**: the full API, the adapter contract, the field-path mapping table, live-region and focus behavior, and recipes.
- **[Live demo](https://afshinhaghighat.github.io/form-error-bridge/)**: a playground with six backend formats and a screen reader log, an adapter gallery, a path lab and a payload lab where you can paste your own responses.
- **[Changelog](CHANGELOG.md)**

### Supported formats at a glance

| Backend | Adapter | Example body |
| --- | --- | --- |
| RFC 9457 / 7807 Problem Details | `problemDetailsAdapter` | `{ type, title, status, errors: [{ pointer, detail, code }] }` |
| ASP.NET Core `ValidationProblemDetails` | `problemDetailsAdapter` | `{ title, status, errors: { "Items[0].Qty": ["…"] } }` |
| JSON:API | `jsonApiAdapter` | `{ errors: [{ source: { pointer: "/data/attributes/email" }, detail }] }` |
| Laravel / Rails | `laravelAdapter` | `{ message, errors: { "items.0.qty": ["…"] } }` |
| Django REST Framework | `drfAdapter` | `{ email: ["…"], items: [{}, { qty: ["…"] }], non_field_errors: ["…"] }` |
| FastAPI / Pydantic | `fastApiAdapter` | `{ detail: [{ loc: ["body", "email"], msg, type }] }` |
| Zod (`ZodError`, tRPC, server actions) | `zodAdapter` | `{ issues: [{ path: ["email"], message, code }] }` |
| Zod `flatten()` | `zodFlattenedAdapter` | `{ formErrors: [], fieldErrors: { email: ["…"] } }` |
| Your own normalized list | `normalizedAdapter` | `[{ path, message, code }]` |
| Generic envelope | `messageAdapter` | `{ message: "…" }` or `{ error: "…" }` |

## Known limitations

- **ASP.NET PascalCase names.** Names like `Items[0].Qty` are normalized to `Items.0.Qty`. If your form uses camelCase, add a `pathMap` function. The [reference](docs/reference.md#recipes) has a one-liner.
- **Field detection in React Hook Form.** The default check treats a path as rendered when the form has a value for it or an element with that `name` exists. Fields with no default value and no `name` attribute (some custom components) should be listed with `isKnownField`.
- **Document order.** Focus follows document order only for inputs with a matching `name` attribute. Other fields fall back to server order, or you can pass `fieldOrder`.
- **GraphQL.** GraphQL `errors[].path` points at the query, not at your input, so there is no built-in GraphQL adapter. `userErrors`-style payloads take a few lines with `defineAdapter`. The reference has an example.
- **React only, for now.** The UI integration is React Hook Form only. The core works anywhere, and Vue, Svelte and vanilla integrations are welcome contributions.

## Development

```bash
npm install
npm test            # vitest: unit, adapter and React Hook Form integration tests
npm run typecheck
npm run build       # tsup → dist/ (ESM + CJS + .d.ts)
npm run smoke       # packs the library and installs it into a clean consumer project
npm run demo:dev    # runs the demo locally at http://localhost:5173/form-error-bridge/
```

### Reproducing the acceptance checks

| Check | Where |
| --- | --- |
| A nested field error and an unknown field both surface, and entered data is kept | `test/react-hook-form.test.tsx` "ACC 1" and `test/bridge.test.ts`. In the demo, keep "Error for a field this form does not render" checked and submit. |
| Editing one errored field clears only its own message | `test/react-hook-form.test.tsx` "ACC 2". In the demo, submit, then edit Email: the ZIP and item errors stay. |
| The quickstart works from a clean checkout | Follow "Runnable example" above. `npm run smoke` installs the packed tarball into a fresh project and checks ESM, CJS and the types. |

## Contributing

Issues and PRs are welcome. If you're adding an adapter, please include a real response fixture in `test/fixtures/payloads.ts` and a detection test, and make sure its `match` doesn't claim other formats' payloads (the detection table test catches that).

## Changelog and versions

Every merged change is logged in [CHANGELOG.md](CHANGELOG.md), and each version is tagged with a [GitHub release](https://github.com/afshinhaghighat/form-error-bridge/releases). Fixes are patch releases and new features are minor releases; while the version is 0.x, a breaking change is a minor release marked **Breaking:** in the changelog. Each pull request adds a changeset (`npx changeset`); see [RELEASING.md](RELEASING.md).

## License

[MIT](./LICENSE) © [Afshin Haghighatnia](https://afshin.dev)
