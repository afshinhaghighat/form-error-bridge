import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import * as React from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { describe, expect, it, vi } from 'vitest';
import { ErrorSummary, FieldError, useFormErrorBridge, type FormErrorBridge } from '../src/react-hook-form';
import * as fx from './fixtures/payloads';

type Values = { name: string; email: string; address: { street: string; zip: string }; items: { sku: string; qty: number }[] };

const defaults: Values = {
  name: 'Ada',
  email: 'ada@example',
  address: { street: '1 Main St', zip: '123' },
  items: [{ sku: 'A-1', qty: 0 }],
};

function TestForm({ server, onBridge, focus }: { server: () => unknown; onBridge?: (b: FormErrorBridge) => void; focus?: 'field' | 'summary' | 'none' }) {
  const form = useForm<Values>({ defaultValues: defaults });
  const items = useFieldArray({ control: form.control, name: 'items' });
  const bridge = useFormErrorBridge(form, { labels: { 'address.zip': 'ZIP code' }, focus });
  onBridge?.(bridge);
  const submit = form.handleSubmit(async () => {
    bridge.apply(server());
  });

  return (
    <form onSubmit={submit} noValidate>
      <ErrorSummary bridge={bridge} />
      <label htmlFor="name">Name</label>
      <input id="name" {...form.register('name')} {...bridge.fieldProps('name')} />
      <FieldError bridge={bridge} name="name" />

      <label htmlFor="email">Email</label>
      <input id="email" {...form.register('email')} {...bridge.fieldProps('email')} />
      <FieldError bridge={bridge} name="email" />

      <label htmlFor="zip">ZIP</label>
      <input id="zip" {...form.register('address.zip')} {...bridge.fieldProps('address.zip')} />
      <FieldError bridge={bridge} name="address.zip" />

      {items.fields.map((f, i) => (
        <div key={f.id}>
          <label htmlFor={`qty-${i}`}>Qty {i + 1}</label>
          <input id={`qty-${i}`} type="number" {...form.register(`items.${i}.qty`, { valueAsNumber: true })} {...bridge.fieldProps(`items.${i}.qty`)} />
          <FieldError bridge={bridge} name={`items.${i}.qty`} />
        </div>
      ))}
      <button type="submit">Save</button>
    </form>
  );
}

describe('React Hook Form bridge', () => {
  it('ACC 1: nested field error and unknown field both surface, entered data is kept', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => fx.nestedAndUnknown} />);
    await user.clear(screen.getByLabelText('Name'));
    await user.type(screen.getByLabelText('Name'), 'Grace');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    const zip = screen.getByLabelText('ZIP');
    expect(await screen.findByText('ZIP code must be 5 digits.')).toBeInTheDocument();
    const summary = screen.getByRole('alert');
    expect(summary).toHaveTextContent('ZIP code: ZIP code must be 5 digits.');
    expect(summary).toHaveTextContent('Coupon: This coupon has expired.');
    expect(screen.getByLabelText('Name')).toHaveValue('Grace');
    expect(zip).toHaveValue('123');
  });

  it('binds messages with aria-describedby and aria-invalid', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => fx.problemDetails} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const email = screen.getByLabelText('Email');
    await waitFor(() => expect(email).toHaveAttribute('aria-invalid', 'true'));
    expect(email).toHaveAccessibleDescription('must be a valid email address');
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Name')).not.toHaveAttribute('aria-describedby');
  });

  it('focuses the first errored field in document order, not server order', async () => {
    const user = userEvent.setup();
    // Server lists items.0.qty before email; email comes first in the DOM.
    render(<TestForm server={() => fx.problemDetails} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByLabelText('Email')).toHaveFocus());
  });

  it('can focus the summary instead', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => fx.problemDetails} focus="summary" />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveFocus());
  });

  it('ACC 2: editing one errored field clears only its own stale message', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => fx.problemDetails} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('must be a valid email address')).toBeInTheDocument();
    expect(screen.getByText('must be a positive integer')).toBeInTheDocument();

    await user.type(screen.getByLabelText('Email'), '.com');

    await waitFor(() => expect(screen.queryByText('must be a valid email address')).not.toBeInTheDocument());
    expect(screen.getByText('must be a positive integer')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByRole('alert')).not.toHaveTextContent('valid email');
    expect(screen.getByRole('alert')).toHaveTextContent('Qty (item 1): must be a positive integer');
  });

  it('summary links move focus to the field', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => fx.problemDetails} focus="none" />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(await screen.findByRole('link', { name: /positive integer/ }));
    expect(screen.getByLabelText('Qty 1')).toHaveFocus();
  });

  it('renders several messages for one field as a list', async () => {
    const user = userEvent.setup();
    render(<TestForm server={() => ({ errors: { email: ['Too short', 'Needs an @'] } })} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    const email = screen.getByLabelText('Email');
    await waitFor(() => expect(email).toHaveAccessibleDescription('Too short Needs an @'));
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toContain('Needs an @');
  });

  it('a new response replaces the previous server errors', async () => {
    const user = userEvent.setup();
    let payload: unknown = fx.problemDetails;
    render(<TestForm server={() => payload} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('must be a valid email address')).toBeInTheDocument();

    payload = { errors: { name: ['Name is reserved'] } };
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText('Name is reserved')).toBeInTheDocument();
    expect(screen.queryByText('must be a valid email address')).not.toBeInTheDocument();
  });

  it('clear() removes server errors and the summary', async () => {
    const user = userEvent.setup();
    let bridge!: FormErrorBridge;
    render(<TestForm server={() => fx.nestedAndUnknown} onBridge={(b) => (bridge = b)} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await screen.findByRole('alert');
    act(() => bridge.clear());
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(bridge.summary).toEqual([]);
  });

  it('shows a fallback summary for an unrecognized response', async () => {
    const user = userEvent.setup();
    const spy = vi.fn(() => '<html>500</html>');
    render(<TestForm server={spy} />);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong');
  });
});
