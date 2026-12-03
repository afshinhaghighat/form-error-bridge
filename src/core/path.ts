/**
 * A path as a server might send it. All of these describe the same field:
 *
 * - `"items[0].name"`       bracket + dot notation (Rails, ASP.NET, Laravel input names)
 * - `"items.0.name"`        dot notation (Laravel, React Hook Form)
 * - `"items[0][name]"`      PHP / Rails nested params
 * - `"/items/0/name"`       JSON Pointer (RFC 6901, used by RFC 9457 and JSON:API)
 * - `"#/items/0/name"`      JSON Pointer in URI fragment form
 * - `"$.items[0].name"`     JSONPath (System.Text.Json, some OpenAPI validators)
 * - `["items", 0, "name"]`  segment arrays (Zod, Pydantic/FastAPI, Yup)
 */
export type RawPath = string | ReadonlyArray<string | number> | null | undefined;

const BRACKET = /\[\s*(?:"([^"]*)"|'([^']*)'|([^\]]*?))\s*\]/g;

function decodePointerSegment(segment: string, fragment: boolean): string {
  let s = segment;
  if (fragment) {
    try {
      s = decodeURIComponent(s);
    } catch {
      /* keep the raw segment */
    }
  }
  return s.replace(/~1/g, '/').replace(/~0/g, '~');
}

/**
 * Split any supported path notation into its segments.
 * Numeric segments stay strings so the output is stable across notations.
 */
export function pathSegments(input: RawPath): string[] {
  if (input == null) return [];

  if (typeof input !== 'string') {
    return input.map((s) => String(s)).filter((s) => s !== '');
  }

  const raw = input.trim();
  if (raw === '') return [];

  // JSON Pointer: "/a/0/b" or "#/a/0/b"
  if (raw.startsWith('/') || raw.startsWith('#/') || raw === '#') {
    const fragment = raw.startsWith('#');
    const body = fragment ? raw.slice(1) : raw;
    return body
      .split('/')
      .slice(1)
      .map((s) => decodePointerSegment(s, fragment))
      .filter((s) => s !== '');
  }

  // JSONPath root: "$", "$.a", "$[0]"
  let s = raw;
  if (s === '$') return [];
  if (s.startsWith('$.') || s.startsWith('$[')) s = s.slice(1);

  // Brackets become dots: a[0][b] -> a.0.b, a["x.y"] keeps quoted key intact via placeholder
  const quoted: string[] = [];
  s = s.replace(BRACKET, (_m, dq: string | undefined, sq: string | undefined, bare: string | undefined) => {
    const key = dq ?? sq;
    if (key !== undefined && key.includes('.')) {
      quoted.push(key);
      return `.\u0000${quoted.length - 1}\u0000`;
    }
    return `.${key ?? bare ?? ''}`;
  });

  return s
    .split('.')
    .map((seg) => seg.replace(/\u0000(\d+)\u0000/g, (_m, i: string) => quoted[Number(i)] ?? ''))
    .map((seg) => seg.trim())
    .filter((seg) => seg !== '');
}

/**
 * Normalize any supported notation to the dotted form used by React Hook Form
 * (`items.0.name`). Returns `null` for an empty path, which means "the whole form".
 *
 * @example
 * normalizePath('/items/0/name')     // "items.0.name"
 * normalizePath('items[0][name]')    // "items.0.name"
 * normalizePath(['items', 0, 'name']) // "items.0.name"
 * normalizePath('')                  // null
 */
export function normalizePath(input: RawPath): string | null {
  const segments = pathSegments(input);
  return segments.length === 0 ? null : segments.join('.');
}

/** Convert a dotted path back to a JSON Pointer (`items.0.name` -> `/items/0/name`). */
export function toJsonPointer(path: string | null): string {
  if (!path) return '';
  return '/' + pathSegments(path).map((s) => s.replace(/~/g, '~0').replace(/\//g, '~1')).join('/');
}

/** Every ancestor of a dotted path, nearest first: `a.0.b` -> [`a.0`, `a`]. */
export function ancestorPaths(path: string): string[] {
  const segments = path.split('.');
  const out: string[] = [];
  for (let i = segments.length - 1; i > 0; i--) out.push(segments.slice(0, i).join('.'));
  return out;
}

/** True when `path` equals `other` or sits underneath it. */
export function isSameOrDescendant(path: string, other: string): boolean {
  return path === other || path.startsWith(other + '.');
}

/** Read a value at a dotted path from a plain object or array. */
export function getAtPath(source: unknown, path: string): unknown {
  let cur: unknown = source;
  for (const seg of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = (cur as Record<string, unknown>)[seg];
  }
  return cur;
}

/**
 * Turn the last meaningful segment of a path into a readable label.
 * `shipping.postal_code` -> "Postal code", `items.2.qty` -> "Qty (item 3)".
 */
export function humanizePath(path: string): string {
  const segments = path.split('.');
  let last = segments[segments.length - 1] ?? path;
  let index: number | null = null;

  if (/^\d+$/.test(last) && segments.length > 1) {
    index = Number(last);
    last = segments[segments.length - 2] ?? last;
  } else {
    const numeric = [...segments].reverse().find((s) => /^\d+$/.test(s));
    if (numeric !== undefined) index = Number(numeric);
  }

  const words = last
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .toLowerCase();
  const label = words.charAt(0).toUpperCase() + words.slice(1);
  return index === null ? label : `${label} (item ${index + 1})`;
}
