/** Real-world shaped error payloads, one per supported backend. Shared by tests, docs and the demo. */

export const problemDetails = {
  type: 'https://example.com/probs/validation',
  title: 'Your request is not valid.',
  status: 422,
  errors: [
    { detail: 'must be a positive integer', pointer: '#/items/0/qty', code: 'too_small' },
    { detail: 'must be a valid email address', pointer: '/email', code: 'invalid_email' },
  ],
};

export const problemDetailsInvalidParams = {
  type: 'https://example.net/validation-error',
  title: "Your request parameters didn't validate.",
  'invalid-params': [
    { name: 'age', reason: 'must be a positive integer' },
    { name: 'color', reason: "must be 'green', 'red' or 'blue'" },
  ],
};

export const aspNetValidationProblem = {
  type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
  title: 'One or more validation errors occurred.',
  status: 400,
  errors: { 'Items[0].Qty': ['The field Qty must be between 1 and 99.'], Email: ['The Email field is required.'] },
};

export const jsonApi = {
  errors: [
    { status: '422', code: 'blank', source: { pointer: '/data/attributes/firstName' }, title: 'Invalid Attribute', detail: 'First name must contain at least two characters.' },
    { status: '422', source: { parameter: 'include' }, detail: 'Unknown include.' },
    { status: '409', title: 'Conflict', detail: 'This order was modified by someone else.' },
  ],
};

export const laravel = {
  message: 'The email field must be a valid email address. (and 2 more errors)',
  errors: {
    email: ['The email field must be a valid email address.'],
    'items.0.qty': ['The items.0.qty field must be at least 1.'],
    password: ['The password field must be at least 8 characters.', 'The password field must contain a number.'],
  },
};

export const drf = {
  email: ['Enter a valid email address.'],
  address: { zip: ['Ensure this field has no more than 5 characters.'] },
  items: [{}, { qty: ['Ensure this value is greater than or equal to 1.'] }],
  non_field_errors: ['The fields start and end must make a unique set.'],
};

export const fastApi = {
  detail: [
    { type: 'missing', loc: ['body', 'email'], msg: 'Field required', input: {} },
    { type: 'greater_than_equal', loc: ['body', 'items', 0, 'qty'], msg: 'Input should be greater than or equal to 1', ctx: { ge: 1 } },
  ],
};

export const zodIssues = {
  name: 'ZodError',
  issues: [
    { code: 'too_small', minimum: 1, origin: 'number', inclusive: true, path: ['items', 0, 'qty'], message: 'Too small: expected number to be >=1' },
    { code: 'invalid_format', format: 'email', path: ['email'], message: 'Invalid email address' },
  ],
};

export const zodFlattened = {
  formErrors: ['Passwords do not match'],
  fieldErrors: { email: ['Invalid email address'], name: ['Too short', 'Too short'] },
};

export const normalized = [
  { path: 'email', code: 'taken', message: 'Email is already registered.' },
  { path: null, message: 'Signups are paused.' },
];

/** The acceptance-criteria payload: a nested field error plus a field the form does not render. */
export const nestedAndUnknown = {
  type: 'about:blank',
  title: 'Validation failed',
  status: 422,
  errors: [
    { pointer: '/address/zip', detail: 'ZIP code must be 5 digits.', code: 'invalid_zip' },
    { pointer: '/coupon', detail: 'This coupon has expired.', code: 'expired' },
  ],
};
