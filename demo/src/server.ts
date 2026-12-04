import { z } from 'zod';

/**
 * A fake backend that validates with Zod on the "server", then serializes the
 * issues in the error format of a real framework. Everything runs in the browser.
 */

export type Backend = 'problem-details' | 'json-api' | 'laravel' | 'drf' | 'fastapi' | 'zod';

export const BACKENDS: { id: Backend; label: string; hint: string }[] = [
  { id: 'problem-details', label: 'RFC 9457 Problem Details', hint: 'Spring, ASP.NET, Symfony, many Node APIs' },
  { id: 'json-api', label: 'JSON:API', hint: 'Rails jsonapi-serializer, Ember Data, Drupal' },
  { id: 'laravel', label: 'Laravel / Rails error bag', hint: 'Laravel 422, Rails model.errors' },
  { id: 'drf', label: 'Django REST Framework', hint: 'Serializer.errors, nested + list fields' },
  { id: 'fastapi', label: 'FastAPI / Pydantic', hint: 'detail[].loc, msg, type' },
  { id: 'zod', label: 'Zod issues', hint: 'tRPC, Next.js server actions, Hono' },
];

export interface ServerOptions {
  backend: Backend;
  unknownField: boolean;
  formLevel: boolean;
  brokenGateway: boolean;
}

export interface Values {
  name: string;
  email: string;
  address: { street: string; zip: string };
  items: { sku: string; qty: number }[];
}

const TAKEN_EMAILS = new Set(['ada@example.com', 'taken@example.com']);
const OUT_OF_STOCK = new Set(['Z-9']);

const orderSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { message: 'Name must be at least 2 characters.' })
    .regex(/^[^\d]*$/, { message: 'Name cannot contain numbers.' }),
  email: z
    .email({ message: 'Enter a valid email address.' })
    .refine((v) => !TAKEN_EMAILS.has(v.toLowerCase()), { message: 'This email is already registered.', params: { code: 'taken' } }),
  address: z.object({
    street: z.string().trim().min(1, { message: 'Street is required.' }),
    zip: z.string().regex(/^\d{5}$/, { message: 'ZIP code must be 5 digits.' }),
  }),
  items: z
    .array(
      z.object({
        sku: z
          .string()
          .regex(/^[A-Z]-\d+$/, { message: 'SKU looks like A-1.' })
          .refine((v) => !OUT_OF_STOCK.has(v), { message: 'This item is out of stock.', params: { code: 'out_of_stock' } }),
        qty: z
          .number({ message: 'Quantity must be a number.' })
          .int({ message: 'Quantity must be a whole number.' })
          .min(1, { message: 'Quantity must be at least 1.' })
          .max(99, { message: 'Quantity must be 99 or less.' }),
      }),
    )
    .min(1, { message: 'Add at least one item.' }),
});

interface Issue {
  path: (string | number)[];
  message: string;
  code: string;
}

function issuesFor(values: Values, opts: ServerOptions): Issue[] {
  const parsed = orderSchema.safeParse(values);
  const issues: Issue[] = parsed.success
    ? []
    : parsed.error.issues.map((i) => ({
        path: i.path as (string | number)[],
        message: i.message,
        code: (i.code === 'custom' && (i as { params?: { code?: string } }).params?.code) || i.code,
      }));
  if (opts.unknownField) issues.push({ path: ['coupon'], message: 'This coupon has expired.', code: 'expired' });
  if (opts.formLevel) issues.push({ path: [], message: 'The payment provider is unavailable. Your card was not charged.', code: 'provider_unavailable' });
  return issues;
}

function setDeep(target: Record<string, unknown>, path: (string | number)[], message: string) {
  let cur: Record<string, unknown> | unknown[] = target;
  path.forEach((seg, i) => {
    const last = i === path.length - 1;
    const nextIsIndex = typeof path[i + 1] === 'number';
    const holder = cur as Record<string | number, unknown>;
    if (last) {
      const list = (holder[seg] as string[] | undefined) ?? [];
      list.push(message);
      holder[seg] = list;
    } else {
      if (holder[seg] === undefined) {
        holder[seg] = nextIsIndex ? [] : {};
      }
      if (Array.isArray(holder[seg])) {
        const arr = holder[seg] as unknown[];
        for (let k = 0; k < (path[i + 1] as number); k++) if (arr[k] === undefined) arr[k] = {};
      }
      cur = holder[seg] as Record<string, unknown>;
    }
  });
}

function serialize(issues: Issue[], backend: Backend): unknown {
  switch (backend) {
    case 'problem-details':
      return {
        type: 'https://api.example.com/problems/validation',
        title: 'Your request is not valid.',
        status: 422,
        errors: issues.map((i) => ({ pointer: i.path.length ? '#/' + i.path.join('/') : '', detail: i.message, code: i.code })),
      };
    case 'json-api':
      return {
        errors: issues.map((i) =>
          i.path.length
            ? { status: '422', code: i.code, source: { pointer: '/data/attributes/' + i.path.join('/') }, title: 'Invalid Attribute', detail: i.message }
            : { status: '503', code: i.code, title: 'Service Unavailable', detail: i.message },
        ),
      };
    case 'laravel': {
      const errors: Record<string, string[]> = {};
      for (const i of issues) (errors[i.path.length ? i.path.join('.') : 'form'] ??= []).push(i.message);
      const more = issues.length - 1;
      return { message: `${issues[0]?.message ?? ''}${more > 0 ? ` (and ${more} more error${more > 1 ? 's' : ''})` : ''}`, errors };
    }
    case 'drf': {
      const body: Record<string, unknown> = {};
      for (const i of issues) setDeep(body, i.path.length ? i.path : ['non_field_errors'], i.message);
      return body;
    }
    case 'fastapi':
      return { detail: issues.map((i) => ({ type: i.code, loc: ['body', ...i.path], msg: i.message, input: null })) };
    case 'zod':
      return { name: 'ZodError', issues: issues.map((i) => ({ code: i.code, path: i.path, message: i.message })) };
  }
}

export interface ServerResponse {
  ok: boolean;
  status: number;
  contentType: string;
  body: unknown;
}

/** Simulates `POST /api/orders` with a little latency. */
export async function submitOrder(values: Values, opts: ServerOptions): Promise<ServerResponse> {
  await new Promise((r) => setTimeout(r, 450));
  if (opts.brokenGateway) {
    return { ok: false, status: 502, contentType: 'text/html', body: '<html><body><h1>502 Bad Gateway</h1></body></html>' };
  }
  const issues = issuesFor(values, opts);
  if (issues.length === 0) return { ok: true, status: 201, contentType: 'application/json', body: { id: 'ord_' + Math.random().toString(36).slice(2, 8) } };
  const contentType = opts.backend === 'problem-details' ? 'application/problem+json' : opts.backend === 'json-api' ? 'application/vnd.api+json' : 'application/json';
  return { ok: false, status: opts.formLevel && issues.length === 1 ? 503 : 422, contentType, body: serialize(issues, opts.backend) };
}
