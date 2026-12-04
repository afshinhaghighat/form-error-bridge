// Runnable example: `npm run build && node examples/basic.mjs`
import { bridgeErrors } from 'form-error-bridge';

// A Laravel-style 422 body with a nested field, a repeated field and a field the form does not render.
const response = {
  message: 'The email field must be a valid email address. (and 3 more errors)',
  errors: {
    email: ['The email field must be a valid email address.'],
    'items.0.qty': ['The quantity must be at least 1.'],
    password: ['Must be at least 8 characters.', 'Must contain a number.'],
    coupon: ['This coupon has expired.'],
  },
};

const rendered = ['email', 'password', 'items.0.qty'];

const result = bridgeErrors(response, {
  isKnownField: (path) => rendered.includes(path),
  labels: { 'items.0.qty': 'Quantity' },
});

console.log('adapter:   ', result.adapter);
console.log('first focus:', result.firstPath);
for (const [path, entry] of Object.entries(result.fields)) console.log(`field ${path.padEnd(12)} ${entry.message}`);
for (const entry of result.form) console.log(`form        ${entry.message}`);
