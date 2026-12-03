import { describe, expect, it } from 'vitest';
import { bridgeErrors, readErrorBody, resolveMessage } from '../src';
import * as fx from './fixtures/payloads';

const known = (...paths: string[]) => (p: string) => paths.includes(p);

describe('bridgeErrors', () => {
  it('surfaces a nested field error and an unknown field together (ACC 1)', () => {
    const r = bridgeErrors(fx.nestedAndUnknown, { isKnownField: known('name', 'address', 'address.zip') });
    expect(r.fields['address.zip'].message).toBe('ZIP code must be 5 digits.');
    expect(r.form).toEqual([{ path: 'coupon', code: 'expired', message: 'Coupon: This coupon has expired.' }]);
    expect(r.summary.map((s) => s.message)).toEqual(['Zip: ZIP code must be 5 digits.', 'Coupon: This coupon has expired.']);
    expect(r.firstPath).toBe('address.zip');
  });

  it('bubbles errors for unrendered children to the nearest known ancestor', () => {
    const r = bridgeErrors({ errors: { 'items.0': ['Duplicate SKU'], 'tags.3.extra': ['Bad tag'] } }, {
      isKnownField: known('items', 'tags.3'),
    });
    expect(r.fields.items.message).toBe('Duplicate SKU');
    expect(r.fields.items.sourcePaths).toEqual(['items.0']);
    expect(r.fields['tags.3'].message).toBe('Bad tag');
  });

  it('keeps repeated errors understandable: de-duplicates and joins as sentences', () => {
    const r = bridgeErrors([
      { path: 'password', message: 'Too short' },
      { path: 'password', message: 'Too short' },
      { path: 'password', message: 'Needs a digit' },
    ]);
    expect(r.fields.password.messages).toEqual(['Too short', 'Needs a digit']);
    expect(r.fields.password.message).toBe('Too short. Needs a digit.');
  });

  it('uses a safe fallback for unknown codes when server text is disabled', () => {
    const r = bridgeErrors([{ path: 'email', code: 'E_SQL_23505', message: 'duplicate key value violates unique constraint "users_email_key"' }], {
      useServerMessages: false,
      messages: { taken: 'Already in use.' },
    });
    expect(r.fields.email.message).toBe('This value is not valid.');
  });

  it('prefers configured messages, with templates and functions', () => {
    const r = bridgeErrors(
      [
        { path: 'email', code: 'taken', message: 'exists' },
        { path: 'age', code: 'min', params: { min: 18 } },
      ],
      {
        labels: { email: 'Email address' },
        messages: { taken: '{label} is already registered.', min: (ctx) => `Must be ${ctx.params.min} or older.` },
      },
    );
    expect(r.fields.email.message).toBe('Email address is already registered.');
    expect(r.fields.age.message).toBe('Must be 18 or older.');
    expect(r.summary[0].message).toBe('Email address: Email address is already registered.');
  });

  it('falls back when a code has no message and the server sent no text', () => {
    const r = bridgeErrors([{ path: 'email', code: 'weird' }], { fallbackMessage: 'Check {label}.' });
    expect(r.fields.email.message).toBe('Check Email.');
  });

  it('never fails silently on an unrecognized payload', () => {
    const r = bridgeErrors('<html><body>502 Bad Gateway</body></html>');
    expect(r.adapter).toBeNull();
    expect(r.hasErrors).toBe(true);
    expect(r.form[0].message).toBe('Something went wrong. Please review the form and try again.');
  });

  it('treats form-level keys as the whole form', () => {
    const r = bridgeErrors({ errors: { base: ['Account is locked'], email: ['Bad'] } });
    expect(r.form[0].message).toBe('Account is locked');
  });

  it('maps server field names to form field names', () => {
    const r = bridgeErrors({ errors: { user_email: ['Bad'], 'shipping_address.zip': ['Bad zip'] } }, {
      pathMap: { user_email: 'email', shipping_address: 'address' },
    });
    expect(Object.keys(r.fields)).toEqual(['email', 'address.zip']);
  });

  it('orders fields by fieldOrder, including nested paths under a listed ancestor', () => {
    const r = bridgeErrors({ errors: { 'items.0.qty': ['a'], email: ['b'], name: ['c'] } }, {
      fieldOrder: ['name', 'email', 'items'],
    });
    expect(r.fieldOrder).toEqual(['name', 'email', 'items.0.qty']);
  });

  it('resolveMessage works standalone', () => {
    expect(resolveMessage({ code: 'x' }, null)).toBe('Something went wrong. Please review the form and try again.');
  });
});

describe('readErrorBody', () => {
  it('parses JSON, falls back to text, and returns null for empty bodies', async () => {
    expect(await readErrorBody(new Response('{"a":1}'))).toEqual({ a: 1 });
    expect(await readErrorBody(new Response('oops'))).toBe('oops');
    expect(await readErrorBody(new Response(''))).toBeNull();
  });
});
