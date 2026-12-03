# form-error-bridge reference

- [Core API](#core-api)
- [Options](#options)
- [Result shape](#result-shape)
- [Adapter contract](#adapter-contract)
- [Built-in adapters](#built-in-adapters)
- [Field-path mapping table](#field-path-mapping-table)
- [Message resolution](#message-resolution)
- [React Hook Form API](#react-hook-form-api)
- [Live region, focus and ARIA behavior](#live-region-focus-and-aria-behavior)
- [Recipes](#recipes)

---

## Core API

Import from `form-error-bridge`. The core has no dependencies and doesn't touch the DOM.

| Function | What it does |
| --- | --- |
| `bridgeErrors(payload, options?)` | The main entry point. Detects the format, normalizes paths, attaches errors to fields and returns a [`BridgeResult`](#result-shape). |
| `extractErrors(payload, options?)` | Runs only detection and extraction, and returns `{ adapter, errors: RawError[] }`. |
| `resolveMessage(raw, path, options?)` | Resolves the text for one error. See [Message resolution](#message-resolution). |
| `readErrorBody(response)` | Reads a `fetch` `Response` safely. Returns parsed JSON, the text body, or `null`, and never throws. |
| `detectAdapter(payload, adapters?)` | Returns the first adapter whose `match` accepts the payload, or `null`. |
| `defineAdapter(name, match, extract)` | Builds an adapter. |
| `normalizePath(raw)` | Converts any [path notation](#field-path-mapping-table) to `items.0.qty`, or `null` for the whole form. |
| `pathSegments(raw)` | Same as `normalizePath`, but returns the segments as an array. |
| `toJsonPointer(path)` | `items.0.qty` → `/items/0/qty` |
| `ancestorPaths(path)` | `a.0.b` → `["a.0", "a"]` |
| `isSameOrDescendant(path, other)` | Returns `true` when `path` is `other` or sits below it. |
| `getAtPath(obj, path)` | Reads a value at a dotted path. |
| `humanizePath(path)` | `shipping.postal_code` → `Postal code`, `items.2.qty` → `Qty (item 3)` |
| `errorIdFor(path, prefix?)` | Builds a stable DOM id for a field's message: `prefix-items-0-qty-error`. |
| `joinAsSentences(messages)` | The default way several messages are joined. |

## Options

`BridgeOptions`. All options are optional.

| Option | Type | Default | Purpose |
| --- | --- | --- | --- |
| `adapters` | `Adapter \| Adapter[]` | `defaultAdapters` | The adapters to try, in order. Pass one adapter to skip detection. |
| `isKnownField` | `(path) => boolean` | every path is known | Says which paths the form renders. Errors for other paths move up to an ancestor or become form-level rows. |
| `labels` | `Record<path, string> \| (path) => string \| undefined` | `humanizePath` | Field names used in the summary and in `{label}`. |
| `messages` | `Record<code, string \| (ctx) => string \| undefined>` | none | Your copy for each error code. Strings can use `{label}`, `{path}`, `{code}` and any key from `params`. |
| `useServerMessages` | `boolean` | `true` | Use the server's text when no code matches. Set it to `false` if your server text isn't written for end users. |
| `fallbackMessage` | `string` | `"This value is not valid."` | Used for a field error with no matching code and no usable text. Templates work here too. |
| `formFallbackMessage` | `string` | `"Something went wrong. Please review the form and try again."` | Used for an unrecognized payload, or a form-level error with no text. |
| `pathMap` | `Record<string, string> \| (path) => string \| null \| undefined` | none | Renames server paths. Object keys also match prefixes, so `{ shipping_address: 'address' }` maps `shipping_address.zip` to `address.zip`. |
| `formLevelKeys` | `string[]` | `non_field_errors`, `__all__`, `_root`, `_form`, `_schema`, `root`, `form`, `base` | Top-level keys that mean the whole form. |
| `fieldOrder` | `string[]` | server order | The presentation and focus order. Nested paths are ranked by their nearest listed ancestor. |
| `joinMessages` | `(messages) => string` | `joinAsSentences` | Combines several messages for one field into one string. |

## Result shape

```ts
interface BridgeResult {
  fields: Record<string, FieldErrorEntry>; // keyed by a dotted path the form renders
  fieldOrder: string[];                    // presentation order
  form: FormErrorEntry[];                  // form-level rows, including fields the form does not render
  summary: SummaryItem[];                  // fields first, then form-level rows
  firstPath: string | null;                // the field to focus
  adapter: string | null;                  // which adapter matched, or null
  hasErrors: boolean;
}

interface FieldErrorEntry {
  path: string;          // where it is attached
  messages: string[];    // de-duplicated, in server order
  codes: string[];       // same order as messages ("server" when the server sent no code)
  message: string;       // messages joined, ready to render
  sourcePaths: string[]; // paths the server sent (differ from `path` when moved up to an ancestor)
}

interface FormErrorEntry { path: string | null; code: string; message: string }
interface SummaryItem { key: string; path: string | null; label: string | null; message: string }
```

An unrecognized payload (an HTML 502 page, an empty body, a thrown `TypeError`) still returns `hasErrors: true` with one `formFallbackMessage` row, so a failed submit never fails silently.

## Adapter contract

```ts
interface Adapter {
  name: string;
  match(payload: unknown): boolean;    // cheap, side-effect free, strict
  extract(payload: unknown): RawError[];
}

interface RawError {
  path?: string | (string | number)[] | null; // any notation; empty means the whole form
  code?: string;                               // machine-readable, used for `messages[code]`
  message?: string;                            // the server's text
  params?: Record<string, unknown>;            // values for templates, e.g. { min: 1 }
}
```

Rules for writing an adapter:

1. **`match` must be strict.** Detection stops at the first match, so a loose matcher steals payloads from adapters further down the list. Check for the keys that make your format unique.
2. **`match` and `extract` must not throw for well-formed input.** If `match` throws anyway, the adapter is treated as not matching. If `extract` throws, the result is the form-level fallback.
3. **Return paths as the server sends them.** Normalization happens afterwards. Strip only prefixes that belong to the format itself, like JSON:API's `/data/attributes`.
4. **Use an empty path for form-level errors.** Use `null`, `""`, `[]` or `"/"`.
5. **Pass codes and params through.** That's what lets people replace server text with their own copy.

To combine your adapter with the defaults:

```ts
import { bridgeErrors, defaultAdapters, defineAdapter } from 'form-error-bridge';

const shopifyUserErrors = defineAdapter(
  'shopify-user-errors',
  (p) => typeof p === 'object' && p !== null && Array.isArray((p as any).userErrors),
  (p) => (p as any).userErrors.map((e: any) => ({ path: e.field, code: e.code, message: e.message })),
);

bridgeErrors(payload, { adapters: [shopifyUserErrors, ...defaultAdapters] });
```

## Built-in adapters

They're tried in this order (`defaultAdapters`):

| # | Adapter | Matches when | Path from | Code from | Form-level |
| --- | --- | --- | --- | --- | --- |
| 1 | `normalizedAdapter` | an array (or `{ errors: [] }` with no `type`/`title`/`status`) whose items all have `path`/`field` plus `message`/`code` | `path` or `field` | `code` | `path: null` |
| 2 | `problemDetailsAdapter` | `type`, `title` or `status`, plus `errors`, `invalid-params` or `detail` | `pointer`, `field`, `name`, `path`, `parameter`; `invalid-params[].name`; `errors` object keys | `code` or `type` | an entry without a path; `detail` when there are no field errors |
| 3 | `jsonApiAdapter` | `errors[]` items with `source`, `detail` or `title`, and no `path` | `source.pointer` (with `/data/attributes` and `/data/relationships` stripped) or `source.parameter` | `code` | errors without `source` |
| 4 | `fastApiAdapter` | `detail[]` items with a `loc` array and `msg` | `loc`, minus a leading `body`/`query`/`path`/`header`/`cookie`/`form` | `type` (`ctx` becomes params) | `loc: ["body"]` |
| 5 | `zodAdapter` | `issues[]` items with a `path` array and `message` (a `ZodError` instance or its JSON) | `path` | `code` (other issue keys become params, e.g. `minimum`) | `path: []` |
| 6 | `zodFlattenedAdapter` | `formErrors: string[]` and a `fieldErrors` object | `fieldErrors` keys | none | `formErrors` |
| 7 | `laravelAdapter` | an `errors` object whose values are strings or string arrays (Laravel 422, Rails `model.errors`) | keys | none | keys in `formLevelKeys` (e.g. `base`) |
| 8 | `messageAdapter` | only generic keys (`message`, `error`, `detail`, `title`, `code`, `status`, …) with string values | none | `code` | always |
| 9 | `drfAdapter` | any object whose values are strings, string arrays or nested objects/arrays | the nesting (list positions become indexes) | `code` in `get_full_details()` form | `non_field_errors`, `__all__`, `detail` |

## Field-path mapping table

Every row normalizes to the same dotted path, which is what React Hook Form uses for `register()` and `setError()`.

| Server sends | Notation | Normalized |
| --- | --- | --- |
| `email` | plain | `email` |
| `address.zip` | dot | `address.zip` |
| `items.0.qty` | dot with index (Laravel) | `items.0.qty` |
| `items[0].qty` | bracket index (Rails, ASP.NET, Yup) | `items.0.qty` |
| `items[0][qty]` | PHP / Rails params | `items.0.qty` |
| `items['0']['qty']` / `items["0"]["qty"]` | quoted brackets | `items.0.qty` |
| `meta["x.y"].z` | quoted key containing a dot | segments `meta`, `x.y`, `z` |
| `/items/0/qty` | JSON Pointer (RFC 6901) | `items.0.qty` |
| `#/items/0/qty` | JSON Pointer, URI fragment form (RFC 9457 examples) | `items.0.qty` |
| `/data/attributes/items/0/qty` | JSON:API pointer | `items.0.qty` (stripped by the adapter) |
| `/a~1b/c~0d` | escaped pointer tokens | segments `a/b`, `c~d` |
| `$.items[0].qty` | JSONPath (System.Text.Json) | `items.0.qty` |
| `["items", 0, "qty"]` | segment array (Zod, Pydantic, Yup) | `items.0.qty` |
| `["body", "items", 0, "qty"]` | FastAPI `loc` | `items.0.qty` (location dropped by the adapter) |
| `{ items: [{}, { qty: [...] }] }` | DRF nesting | `items.1.qty` |
| `Items[0].Qty` | ASP.NET PascalCase | `Items.0.Qty` (use `pathMap` to camelCase it) |
| `""`, `"/"`, `"#"`, `"$"`, `[]`, `null` | empty | `null` (the whole form) |
| `non_field_errors`, `__all__`, `base`, … | form-level key | `null` (the whole form) |

**Attachment rules** after normalization:

| Normalized path | `isKnownField` says | Result |
| --- | --- | --- |
| `null` | n/a | a form-level row with the message as is |
| `address.zip` | known | `fields["address.zip"]` |
| `items.0` | unknown, but `items` is known | `fields["items"]` (a field-array root error), with `sourcePaths: ["items.0"]` |
| `coupon` | unknown, no known ancestor | a form-level row: `"Coupon: This coupon has expired."` |

## Message resolution

For each error, in this order:

1. **`messages[code]`.** A string template like `"{label} must be at least {min} characters."`, or a function `(ctx) => string | undefined`. If the function returns `undefined`, resolution moves on to the next step.
2. **The server's text**, unless `useServerMessages: false`.
3. **`fallbackMessage`** for a field, or **`formFallbackMessage`** for the whole form.

Template variables are `{label}`, `{path}`, `{code}`, plus every key in `params`. Zod issue fields (`minimum`, `maximum`, `format`, …), FastAPI `ctx` (`ge`, `max_length`, …) and JSON:API `meta` all arrive as params. A placeholder with no value stays as it is, so it's easy to spot.

**Repeated errors** on one input are de-duplicated by text. The rest are kept in order: `messages` keeps the list, and `message` joins them as sentences (`"Too short. Needs a digit."`). `<FieldError>` renders several messages as a list.

**Unknown codes** never show a raw code. If there's no `messages` entry, the server text is used. If server text is turned off or missing, the fallback is used.

## React Hook Form API

Import from `form-error-bridge/react-hook-form`. This entry also re-exports the whole core API.

### `useFormErrorBridge(form, options?)`

Takes every `BridgeOptions` field, plus:

| Option | Default | Purpose |
| --- | --- | --- |
| `focus` | `"field"` | What to focus after `apply`: `"field"` (the first errored field in document order), `"summary"`, or `"none"`. |
| `clearOnChange` | `true` | Clear a field's server error when the user edits that field. |
| `idPrefix` | `useId()`-based | The prefix for generated element ids. |

`isKnownField` defaults to `knownFieldFromForm(form)`: a path is known when `getValues()` has a value there, or an element with that `name` is in the document.

Returns a `FormErrorBridge`:

| Member | Purpose |
| --- | --- |
| `apply(payload)` | Clears the previous server errors, applies the new ones, sets focus, and returns the `BridgeResult`. |
| `clear()` | Removes every server error the bridge set. Client-side validation errors stay. |
| `summary` | Live rows: field rows that still have a server error, then form-level rows. |
| `formErrors` | Form-level entries from the last response. |
| `result` | The last `BridgeResult`, or `null`. |
| `fieldProps(path, describedBy?)` | `{ 'aria-invalid', 'aria-describedby' }` to spread on an input. Keeps your own `describedBy` id (a hint, for example) first. |
| `errorId(path)` | The id that `<FieldError>` renders and `aria-describedby` points to. |
| `getError(path)` / `getMessages(path)` | The current error for a field (client or server) and its de-duplicated messages. |
| `focusField(path)` | Focuses through RHF's `setFocus`, falling back to `[name=path]`. |
| `summaryRef`, `summaryTitleId` | Used by `<ErrorSummary>`. Wire them yourself if you build your own summary. |

### `applyServerErrors(form, payload, options?)`

The same mapping without React state, for code outside components or when you want full control. It calls `setError(path, { type: 'server', message, types })` for each field and `setError('root.server', …)` for form-level errors, then sets focus. It returns the `BridgeResult`.

### `<ErrorSummary bridge title? headingAs? renderItem? …divProps />`

Renders nothing when there are no errors. Otherwise it renders a `div` with `role="alert"`, `aria-labelledby` pointing at its heading, and `tabIndex={-1}`, so it can take focus. It contains a heading (`h2` by default) and a list. Field rows are links that focus the field. Form-level rows are plain text.

### `<FieldError bridge name …props />`

Renders the field's message in a `<p id={errorId(name)}>`, or a `<ul>` when there are several messages. It shows client-side errors too, so one component covers both.

### Other exports

- `SERVER_ERROR_TYPE` (`"server"`) and `ROOT_ERROR_NAME` (`"root.server"`), for telling server errors apart from client ones in `formState.errors`.
- `sortByDocumentOrder(paths)`, `focusFieldByPath(form, path)` and `knownFieldFromForm(form)`.

## Live region, focus and ARIA behavior

What a screen reader user experiences after a failed submit:

1. **The summary appears with `role="alert"`.** `role="alert"` is an assertive live region, so the heading and rows are announced as soon as the summary is inserted, wherever focus is.
2. **Focus moves to the first errored field in document order** (`focus: "field"`). The screen reader reads that input's label, then its error, because `aria-describedby` points at the `<FieldError>` element and `aria-invalid="true"` is set. Document order is used rather than server order, so focus never jumps backwards.
   - With `focus: "summary"`, the summary container takes focus instead (it has `tabIndex={-1}`). This follows the GOV.UK Design System pattern, which is useful on long forms.
3. **Inline messages are not live regions.** They're read through `aria-describedby` when the field gets focus. Making them live as well would announce every message twice.
4. **Summary links** have `href="#<error-id>"`, pointing at the inline message. On click they call `focusField`, which focuses the input itself, so the user can start typing straight away.
5. **When a field is fixed**, its server error is cleared on the first change event. `aria-invalid` and `aria-describedby` are removed, and its summary row disappears. Removing content from a live region isn't announced, so fixing a field is quiet.
6. **On a new submit**, `apply` replaces all server errors, and the summary is announced again with the new content.

Ids are generated per form instance (from `useId`), so two forms on one page never clash.

## Recipes

**ASP.NET PascalCase to camelCase**

```ts
const camel = (p: string) => p.split('.').map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join('.');
useFormErrorBridge(form, { pathMap: camel });
```

**Don't show raw server text, only your copy**

```ts
useFormErrorBridge(form, {
  useServerMessages: false,
  messages: {
    taken: '{label} is already in use.',
    too_small: '{label} must be at least {minimum}.',
    invalid_format: 'Enter a valid {label}.',
  },
  fallbackMessage: 'Check {label}.',
});
```

**Server field names differ from form names**

```ts
useFormErrorBridge(form, { pathMap: { user_email: 'email', shipping_address: 'address' } });
```

**Errors for a field array as a whole**

Register a field for the array root (or keep a value for it in `defaultValues`) and render `<FieldError name="items" />`. An error for `items.3` that has no rendered input moves up to `items`.

**Next.js server actions / tRPC (Zod)**

```ts
// server
const parsed = schema.safeParse(input);
if (!parsed.success) return { ok: false, issues: parsed.error.issues };

// client
const res = await action(values);
if (!res.ok) errors.apply({ issues: res.issues });
```

**Network failure**

```ts
try {
  const res = await fetch(url, init);
  if (!res.ok) errors.apply(await readErrorBody(res));
} catch {
  errors.apply(null); // shows formFallbackMessage in the summary
}
```

**GraphQL `userErrors`**

```ts
const userErrors = defineAdapter(
  'user-errors',
  (p) => !!p && typeof p === 'object' && 'userErrors' in p,
  (p: any) => p.userErrors.map((e: any) => ({ path: e.field, code: e.code, message: e.message })),
);
errors.apply(data.createProduct); // with options { adapters: [userErrors], pathMap: (p) => p.replace(/^input\./, '') }
```
