import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { bridgeErrors, detectAdapter, defineAdapter } from '../src';
import * as fx from './fixtures/payloads';

const adapterOf = (p: unknown) => detectAdapter(p)?.name ?? null;

describe('adapter detection', () => {
  it.each([
    ['problemDetails', fx.problemDetails, 'problem-details'],
    ['problemDetailsInvalidParams', fx.problemDetailsInvalidParams, 'problem-details'],
    ['aspNetValidationProblem', fx.aspNetValidationProblem, 'problem-details'],
    ['jsonApi', fx.jsonApi, 'json-api'],
    ['laravel', fx.laravel, 'laravel'],
    ['drf', fx.drf, 'drf'],
    ['fastApi', fx.fastApi, 'fastapi'],
    ['zodIssues', fx.zodIssues, 'zod'],
    ['zodFlattened', fx.zodFlattened, 'zod-flattened'],
    ['normalized', fx.normalized, 'normalized'],
    ['message', { message: 'Internal error' }, 'message'],
  ])('%s', (_name, payload, expected) => {
    expect(adapterOf(payload)).toBe(expected);
  });

  it('does not recognize junk', () => {
    expect(adapterOf('<html>502</html>')).toBeNull();
    expect(adapterOf(null)).toBeNull();
    expect(adapterOf(42)).toBeNull();
  });
});

describe('adapter extraction', () => {
  it('problem details: pointers and codes', () => {
    const r = bridgeErrors(fx.problemDetails);
    expect(r.fields['items.0.qty'].message).toBe('must be a positive integer');
    expect(r.fields['items.0.qty'].codes).toEqual(['too_small']);
    expect(r.fields.email.message).toBe('must be a valid email address');
  });

  it('problem details: invalid-params', () => {
    const r = bridgeErrors(fx.problemDetailsInvalidParams);
    expect(Object.keys(r.fields)).toEqual(['age', 'color']);
  });

  it('ASP.NET: bracket paths, with pathMap for PascalCase', () => {
    const r = bridgeErrors(fx.aspNetValidationProblem, {
      pathMap: (p) => p.split('.').map((s) => s.charAt(0).toLowerCase() + s.slice(1)).join('.'),
    });
    expect(Object.keys(r.fields)).toEqual(['items.0.qty', 'email']);
  });

  it('problem details with no field errors becomes a form error', () => {
    const r = bridgeErrors({ type: 'about:blank', title: 'Conflict', status: 409, detail: 'Order already paid.' });
    expect(r.fields).toEqual({});
    expect(r.form).toEqual([{ path: null, code: 'about:blank', message: 'Order already paid.' }]);
  });

  it('JSON:API: strips /data/attributes and keeps sourceless errors at form level', () => {
    const r = bridgeErrors(fx.jsonApi);
    expect(r.fields.firstName.message).toBe('First name must contain at least two characters.');
    expect(r.fields.include.message).toBe('Unknown include.');
    expect(r.form.map((e) => e.message)).toEqual(['This order was modified by someone else.']);
  });

  it('Laravel: several messages for one field', () => {
    const r = bridgeErrors(fx.laravel);
    expect(r.fields.password.messages).toHaveLength(2);
    expect(r.fields.password.message).toBe(
      'The password field must be at least 8 characters. The password field must contain a number.',
    );
    expect(r.form).toEqual([]);
  });

  it('DRF: nested objects, list indexes and non_field_errors', () => {
    const r = bridgeErrors(fx.drf);
    expect(Object.keys(r.fields)).toEqual(['email', 'address.zip', 'items.1.qty']);
    expect(r.form.map((e) => e.message)).toEqual(['The fields start and end must make a unique set.']);
  });

  it('DRF: get_full_details() shape keeps codes', () => {
    const r = bridgeErrors({ email: [{ message: 'Enter a valid email address.', code: 'invalid' }] });
    expect(r.fields.email.codes).toEqual(['invalid']);
  });

  it('FastAPI: drops the body/query location and keeps ctx as params', () => {
    const r = bridgeErrors(fx.fastApi, { messages: { greater_than_equal: '{label} must be at least {ge}.' } });
    expect(r.fields.email.message).toBe('Field required');
    expect(r.fields['items.0.qty'].message).toBe('Qty (item 1) must be at least 1.');
  });

  it('Zod: works with a real ZodError instance', () => {
    const schema = z.object({ email: z.email(), items: z.array(z.object({ qty: z.number().min(1) })) });
    const parsed = schema.safeParse({ email: 'nope', items: [{ qty: 0 }] });
    expect(parsed.success).toBe(false);
    const r = bridgeErrors(parsed.error);
    expect(r.adapter).toBe('zod');
    expect(Object.keys(r.fields).sort()).toEqual(['email', 'items.0.qty']);
    expect(r.fields['items.0.qty'].codes).toEqual(['too_small']);
  });

  it('Zod: JSON-serialized issues and template params', () => {
    const r = bridgeErrors(fx.zodIssues, { messages: { too_small: 'Must be at least {minimum}.' } });
    expect(r.fields['items.0.qty'].message).toBe('Must be at least 1.');
  });

  it('Zod flattened: form errors and duplicate messages', () => {
    const r = bridgeErrors(fx.zodFlattened);
    expect(r.fields.name.messages).toEqual(['Too short']);
    expect(r.form[0].message).toBe('Passwords do not match');
  });

  it('custom adapters take part in detection', () => {
    const graphql = defineAdapter(
      'graphql-user-errors',
      (p) => typeof p === 'object' && p !== null && 'userErrors' in p,
      (p) => (p as { userErrors: Array<{ field: string[]; message: string }> }).userErrors.map((e) => ({ path: e.field, message: e.message })),
    );
    const r = bridgeErrors({ userErrors: [{ field: ['input', 'title'], message: "Title can't be blank" }] }, {
      adapters: [graphql],
      pathMap: (p) => p.replace(/^input\./, ''),
    });
    expect(r.adapter).toBe('graphql-user-errors');
    expect(r.fields.title.message).toBe("Title can't be blank");
  });
});
