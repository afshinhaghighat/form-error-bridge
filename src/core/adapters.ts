import type { Adapter, RawError } from './types';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() !== '' ? v : undefined);
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string');
const toMessages = (v: unknown): string[] =>
  typeof v === 'string' ? [v] : isStringArray(v) ? v : [];

/** Build an adapter from two functions. */
export function defineAdapter(
  name: string,
  match: (payload: unknown) => boolean,
  extract: (payload: unknown) => RawError[],
): Adapter {
  return { name, match, extract };
}

/**
 * The library's own shape: an array of `{ path, message, code }`, or `{ errors: [...] }` of it.
 * Useful when you control the backend or pre-process errors yourself.
 */
export const normalizedAdapter: Adapter = defineAdapter(
  'normalized',
  (p) => {
    const list = Array.isArray(p)
      ? p
      : isObj(p) && Array.isArray(p.errors) && !('type' in p || 'title' in p || 'status' in p)
        ? p.errors
        : null;
    return (
      Array.isArray(list) &&
      list.length > 0 &&
      list.every((e) => isObj(e) && ('path' in e || 'field' in e) && (typeof e.message === 'string' || typeof e.code === 'string'))
    );
  },
  (p) => {
    const list = (Array.isArray(p) ? p : (p as Obj).errors) as Obj[];
    return list.map((e) => ({
      path: (e.path ?? e.field) as RawError['path'],
      code: str(e.code),
      message: str(e.message),
      params: isObj(e.params) ? e.params : undefined,
    }));
  },
);

/**
 * RFC 9457 / RFC 7807 Problem Details, including common extensions:
 * - `errors: [{ pointer | field | name, detail | message, code }]` (RFC 9457 example)
 * - `invalid-params: [{ name, reason }]` (RFC 7807 example)
 * - `errors: { "Field": ["msg"] }` (ASP.NET Core ValidationProblemDetails)
 */
export const problemDetailsAdapter: Adapter = defineAdapter(
  'problem-details',
  (p) =>
    isObj(p) &&
    (typeof p.type === 'string' || typeof p.title === 'string' || typeof p.status === 'number') &&
    (Array.isArray(p.errors) || isObj(p.errors) || Array.isArray(p['invalid-params']) || typeof p.detail === 'string'),
  (p) => {
    const body = p as Obj;
    const out: RawError[] = [];

    if (Array.isArray(body.errors)) {
      for (const e of body.errors) {
        if (!isObj(e)) continue;
        out.push({
          path: (e.pointer ?? e.field ?? e.name ?? e.path ?? e.parameter) as RawError['path'],
          code: str(e.code) ?? str(e.type),
          message: str(e.detail) ?? str(e.message) ?? str(e.reason) ?? str(e.title),
          params: isObj(e.params) ? e.params : undefined,
        });
      }
    } else if (isObj(body.errors)) {
      for (const [key, value] of Object.entries(body.errors)) {
        for (const message of toMessages(value)) out.push({ path: key, message });
      }
    }

    if (Array.isArray(body['invalid-params'])) {
      for (const e of body['invalid-params']) {
        if (!isObj(e)) continue;
        out.push({ path: e.name as string, code: str(e.code), message: str(e.reason) ?? str(e.detail) });
      }
    }

    if (out.length === 0) {
      out.push({ path: null, code: str(body.code) ?? str(body.type), message: str(body.detail) ?? str(body.title) });
    }
    return out;
  },
);

/** JSON:API error objects: `{ errors: [{ source: { pointer | parameter }, detail, title, code }] }`. */
export const jsonApiAdapter: Adapter = defineAdapter(
  'json-api',
  (p) =>
    isObj(p) &&
    Array.isArray(p.errors) &&
    p.errors.length > 0 &&
    p.errors.every((e) => isObj(e) && ('source' in e || 'detail' in e || 'title' in e) && !('path' in e)),
  (p) =>
    ((p as Obj).errors as Obj[]).map((e) => {
      const source = isObj(e.source) ? e.source : {};
      let path: string | undefined = str(source.pointer) ?? str(source.parameter);
      // "/data/attributes/email" -> "/email", "/data/relationships/author" -> "/author"
      if (path) path = path.replace(/^\/data\/(attributes|relationships)(?=\/|$)/, '').replace(/^\/data(?=\/|$)/, '');
      return {
        path: path ?? null,
        code: str(e.code),
        message: str(e.detail) ?? str(e.title),
        params: isObj(e.meta) ? e.meta : undefined,
      };
    }),
);

const FASTAPI_LOCATIONS = new Set(['body', 'query', 'path', 'header', 'cookie', 'form']);

/** FastAPI / Pydantic: `{ detail: [{ loc: ["body", "email"], msg, type, ctx }] }`. */
export const fastApiAdapter: Adapter = defineAdapter(
  'fastapi',
  (p) =>
    isObj(p) &&
    Array.isArray(p.detail) &&
    p.detail.length > 0 &&
    p.detail.every((e) => isObj(e) && Array.isArray(e.loc) && typeof e.msg === 'string'),
  (p) =>
    ((p as Obj).detail as Obj[]).map((e) => {
      const loc = [...(e.loc as Array<string | number>)];
      if (loc.length > 0 && FASTAPI_LOCATIONS.has(String(loc[0]))) loc.shift();
      return {
        path: loc,
        code: str(e.type),
        message: str(e.msg),
        params: isObj(e.ctx) ? e.ctx : undefined,
      };
    }),
);

/** A `ZodError`, or its JSON form `{ issues: [{ path, message, code }] }`. Works with Zod 3 and 4 without importing Zod. */
export const zodAdapter: Adapter = defineAdapter(
  'zod',
  (p) =>
    isObj(p) &&
    Array.isArray(p.issues) &&
    p.issues.every((e) => isObj(e) && Array.isArray(e.path) && typeof e.message === 'string'),
  (p) =>
    ((p as Obj).issues as Obj[]).map((e) => {
      const { path, message, code, ...rest } = e;
      return {
        path: path as Array<string | number>,
        code: str(code),
        message: str(message),
        params: rest,
      };
    }),
);

/** Output of `z.flattenError()` / `error.flatten()`: `{ formErrors: string[], fieldErrors: { name: string[] } }`. */
export const zodFlattenedAdapter: Adapter = defineAdapter(
  'zod-flattened',
  (p) => isObj(p) && isStringArray(p.formErrors) && isObj(p.fieldErrors),
  (p) => {
    const body = p as Obj;
    const out: RawError[] = (body.formErrors as string[]).map((message) => ({ path: null, message }));
    for (const [key, value] of Object.entries(body.fieldErrors as Obj)) {
      for (const message of toMessages(value)) out.push({ path: key, message });
    }
    return out;
  },
);

/**
 * An error bag keyed by field: `{ message?, errors: { "items.0.name": ["msg"] } }`.
 * This is Laravel's 422 response and also what Rails `render json: { errors: model.errors }` produces.
 */
export const laravelAdapter: Adapter = defineAdapter(
  'laravel',
  (p) =>
    isObj(p) &&
    isObj(p.errors) &&
    Object.values(p.errors).every((v) => typeof v === 'string' || isStringArray(v)),
  (p) => {
    const out: RawError[] = [];
    for (const [key, value] of Object.entries((p as Obj).errors as Obj)) {
      for (const message of toMessages(value)) out.push({ path: key, message });
    }
    return out;
  },
);

const GENERIC_KEYS = new Set(['message', 'error', 'error_description', 'detail', 'title', 'code', 'status', 'statusCode', 'type']);

/**
 * A plain error envelope with no field information: `{ message }`, `{ error }`, `{ detail: "..." }`.
 * Becomes one form-level error so a generic failure never shows up as a bogus "Message" field.
 */
export const messageAdapter: Adapter = defineAdapter(
  'message',
  (p) =>
    isObj(p) &&
    Object.keys(p).length > 0 &&
    Object.entries(p).every(([k, v]) => GENERIC_KEYS.has(k) && (typeof v === 'string' || typeof v === 'number')) &&
    (typeof p.message === 'string' || typeof p.error === 'string' || typeof p.detail === 'string' || typeof p.title === 'string'),
  (p) => {
    const body = p as Obj;
    const code = str(body.code) ?? (typeof body.error === 'string' && typeof body.message === 'string' ? str(body.error) : undefined);
    const message = str(body.message) ?? str(body.detail) ?? str(body.error_description) ?? str(body.error) ?? str(body.title);
    return [{ path: null, code, message }];
  },
);

const DRF_FORM_KEYS = new Set(['non_field_errors', '__all__', 'detail']);

function walkDrf(node: unknown, path: string[], out: RawError[]): void {
  if (typeof node === 'string') {
    out.push({ path, message: node });
  } else if (Array.isArray(node)) {
    if (node.every((x) => typeof x === 'string' || (isObj(x) && typeof x.message === 'string'))) {
      for (const x of node) {
        if (typeof x === 'string') out.push({ path, message: x });
        else out.push({ path, message: (x as Obj).message as string, code: str((x as Obj).code) });
      }
    } else {
      node.forEach((child, i) => walkDrf(child, [...path, String(i)], out));
    }
  } else if (isObj(node)) {
    for (const [key, child] of Object.entries(node)) {
      const isFormKey = path.length === 0 && DRF_FORM_KEYS.has(key);
      walkDrf(child, isFormKey ? [] : [...path, key], out);
    }
  }
}

/**
 * Django REST Framework serializer errors: `{ email: ["msg"], items: [{}, { qty: ["msg"] }], non_field_errors: ["msg"] }`.
 * Also understands DRF's `{ field: [{ message, code }] }` form from `get_full_details()`.
 * This adapter is deliberately last in the default list because its shape is the loosest.
 */
export const drfAdapter: Adapter = defineAdapter(
  'drf',
  (p) => {
    if (!isObj(p) || Object.keys(p).length === 0) return false;
    const leafOk = (v: unknown): boolean =>
      typeof v === 'string' ||
      (Array.isArray(v) && v.every((x) => typeof x === 'string' || isObj(x) || Array.isArray(x))) ||
      (isObj(v) && Object.values(v).every(leafOk));
    return Object.values(p).every(leafOk);
  },
  (p) => {
    const out: RawError[] = [];
    walkDrf(p, [], out);
    return out;
  },
);

/** Adapters tried by default, strictest first. */
export const defaultAdapters: ReadonlyArray<Adapter> = [
  normalizedAdapter,
  problemDetailsAdapter,
  jsonApiAdapter,
  fastApiAdapter,
  zodAdapter,
  zodFlattenedAdapter,
  laravelAdapter,
  messageAdapter,
  drfAdapter,
];

/** Find the first adapter in `adapters` that recognizes `payload`. */
export function detectAdapter(payload: unknown, adapters: ReadonlyArray<Adapter> = defaultAdapters): Adapter | null {
  for (const adapter of adapters) {
    try {
      if (adapter.match(payload)) return adapter;
    } catch {
      /* a throwing matcher simply does not match */
    }
  }
  return null;
}
