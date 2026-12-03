import { defaultAdapters, detectAdapter } from './adapters';
import { ancestorPaths, humanizePath, normalizePath } from './path';
import type {
  Adapter,
  BridgeOptions,
  BridgeResult,
  FieldErrorEntry,
  FormErrorEntry,
  MessageContext,
  RawError,
  SummaryItem,
} from './types';

export const DEFAULT_FALLBACK_MESSAGE = 'This value is not valid.';
export const DEFAULT_FORM_FALLBACK_MESSAGE = 'Something went wrong. Please review the form and try again.';
export const DEFAULT_FORM_LEVEL_KEYS: ReadonlyArray<string> = [
  'non_field_errors',
  '__all__',
  '_root',
  '_form',
  '_schema',
  'root',
  'form',
  'base',
];

/** Joins messages as sentences: `["Too short", "Must contain a digit."]` -> `"Too short. Must contain a digit."` */
export function joinAsSentences(messages: string[]): string {
  if (messages.length <= 1) return messages[0] ?? '';
  return messages.map((m) => (/[.!?…]$/.test(m.trim()) ? m.trim() : `${m.trim()}.`)).join(' ');
}

function fillTemplate(template: string, ctx: MessageContext): string {
  const values: Record<string, unknown> = { ...ctx.params, label: ctx.label, path: ctx.path ?? '', code: ctx.code };
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const v = values[key];
    return v === undefined || v === null || typeof v === 'object' ? match : String(v);
  });
}

function resolveLabel(path: string, labels: BridgeOptions['labels']): string {
  if (typeof labels === 'function') return labels(path) ?? humanizePath(path);
  return labels?.[path] ?? humanizePath(path);
}

function resolvePathMap(path: string | null, pathMap: BridgeOptions['pathMap']): string | null {
  if (path === null || !pathMap) return path;
  if (typeof pathMap === 'function') {
    const mapped = pathMap(path);
    return mapped === undefined ? path : normalizePath(mapped);
  }
  if (path in pathMap) return normalizePath(pathMap[path]);
  // Also map prefixes: { address: 'shipping' } turns "address.zip" into "shipping.zip".
  for (const ancestor of ancestorPaths(path)) {
    if (ancestor in pathMap) return normalizePath(pathMap[ancestor] + path.slice(ancestor.length));
  }
  return path;
}

/**
 * Resolve the text for one error. Order:
 * 1. `messages[code]` (string template or function)
 * 2. the server's own text, unless `useServerMessages` is false
 * 3. `fallbackMessage` (fields) or `formFallbackMessage` (form level)
 */
export function resolveMessage(
  raw: Pick<RawError, 'code' | 'message' | 'params'>,
  path: string | null,
  options: BridgeOptions = {},
): string {
  const code = raw.code ?? 'server';
  const ctx: MessageContext = {
    code,
    path,
    label: path ? resolveLabel(path, options.labels) : 'Form',
    serverMessage: raw.message,
    params: raw.params ?? {},
  };

  const resolver = raw.code ? options.messages?.[raw.code] : undefined;
  if (typeof resolver === 'string') return fillTemplate(resolver, ctx);
  if (typeof resolver === 'function') {
    const out = resolver(ctx);
    if (out) return out;
  }

  if (options.useServerMessages !== false && raw.message) return raw.message;

  return path
    ? fillTemplate(options.fallbackMessage ?? DEFAULT_FALLBACK_MESSAGE, ctx)
    : options.formFallbackMessage ?? DEFAULT_FORM_FALLBACK_MESSAGE;
}

function asAdapterList(adapters: BridgeOptions['adapters']): ReadonlyArray<Adapter> {
  if (!adapters) return defaultAdapters;
  return 'match' in adapters ? [adapters as Adapter] : (adapters as ReadonlyArray<Adapter>);
}

/** Run the payload through the adapters and return the raw errors plus the adapter name. */
export function extractErrors(payload: unknown, options: BridgeOptions = {}): { adapter: string | null; errors: RawError[] } {
  const adapter = detectAdapter(payload, asAdapterList(options.adapters));
  if (!adapter) return { adapter: null, errors: [] };
  try {
    return { adapter: adapter.name, errors: adapter.extract(payload) };
  } catch {
    return { adapter: null, errors: [] };
  }
}

/**
 * Turn any supported server error payload into field errors, form-level errors and
 * an ordered summary. Pure: no DOM, no framework.
 *
 * @example
 * const result = bridgeErrors(await res.json(), {
 *   isKnownField: (p) => ['email', 'items.0.qty'].includes(p),
 *   messages: { taken: '{label} is already in use.' },
 * });
 * result.fields['email'].message // "Email is already in use."
 */
export function bridgeErrors(payload: unknown, options: BridgeOptions = {}): BridgeResult {
  const { adapter, errors } = extractErrors(payload, options);
  const isKnown = options.isKnownField ?? (() => true);
  const formLevelKeys = new Set(options.formLevelKeys ?? DEFAULT_FORM_LEVEL_KEYS);
  const join = options.joinMessages ?? joinAsSentences;

  const fields = new Map<string, { messages: string[]; codes: string[]; sourcePaths: string[] }>();
  const form: FormErrorEntry[] = [];
  const seenForm = new Set<string>();

  const addForm = (entry: FormErrorEntry) => {
    const key = `${entry.path ?? ''}\u0000${entry.message}`;
    if (seenForm.has(key)) return;
    seenForm.add(key);
    form.push(entry);
  };

  for (const raw of errors) {
    let path = normalizePath(raw.path);
    if (path !== null && formLevelKeys.has(path)) path = null;
    path = resolvePathMap(path, options.pathMap);

    if (path === null) {
      addForm({ path: null, code: raw.code ?? 'server', message: resolveMessage(raw, null, options) });
      continue;
    }

    const target = isKnown(path) ? path : ancestorPaths(path).find((a) => isKnown(a));
    if (target === undefined) {
      // The form does not render this field: keep it visible in the summary, labelled.
      const label = resolveLabel(path, options.labels);
      const message = resolveMessage(raw, path, options);
      addForm({ path, code: raw.code ?? 'server', message: `${label}: ${message}` });
      continue;
    }

    const message = resolveMessage(raw, path, options);
    const bucket = fields.get(target) ?? { messages: [], codes: [], sourcePaths: [] };
    if (!bucket.messages.includes(message)) {
      bucket.messages.push(message);
      bucket.codes.push(raw.code ?? 'server');
    }
    if (!bucket.sourcePaths.includes(path)) bucket.sourcePaths.push(path);
    fields.set(target, bucket);
  }

  if (errors.length === 0) {
    // Unrecognized payload (HTML error page, network error, empty body): never fail silently.
    addForm({ path: null, code: 'unknown', message: options.formFallbackMessage ?? DEFAULT_FORM_FALLBACK_MESSAGE });
  }

  let fieldOrder = [...fields.keys()];
  if (options.fieldOrder) {
    const rank = new Map(options.fieldOrder.map((p, i) => [p, i]));
    const rankOf = (p: string) => rank.get(p) ?? [p, ...ancestorPaths(p)].map((a) => rank.get(a)).find((r) => r !== undefined) ?? Number.MAX_SAFE_INTEGER;
    fieldOrder = fieldOrder
      .map((p, i) => ({ p, i, r: rankOf(p) }))
      .sort((a, b) => a.r - b.r || a.i - b.i)
      .map((x) => x.p);
  }

  const fieldRecord: Record<string, FieldErrorEntry> = {};
  for (const path of fieldOrder) {
    const b = fields.get(path)!;
    fieldRecord[path] = { path, messages: b.messages, codes: b.codes, message: join(b.messages), sourcePaths: b.sourcePaths };
  }

  const summary: SummaryItem[] = [
    ...fieldOrder.map((path) => ({
      key: `field:${path}`,
      path,
      label: resolveLabel(path, options.labels),
      message: `${resolveLabel(path, options.labels)}: ${fieldRecord[path].message}`,
    })),
    ...form.map((e, i) => ({
      key: `form:${i}:${e.path ?? ''}`,
      path: null,
      label: e.path ? resolveLabel(e.path, options.labels) : null,
      message: e.message,
    })),
  ];

  return {
    fields: fieldRecord,
    fieldOrder,
    form,
    summary,
    firstPath: fieldOrder[0] ?? null,
    adapter,
    hasErrors: summary.length > 0,
  };
}

/**
 * Read an error body from a `fetch` Response without throwing.
 * Returns parsed JSON, or the text body, or `null`.
 */
export async function readErrorBody(response: Pick<Response, 'text'>): Promise<unknown> {
  let text: string;
  try {
    text = await response.text();
  } catch {
    return null;
  }
  if (text.trim() === '') return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}
