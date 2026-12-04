import * as React from 'react';
import type { FieldError as RHFFieldError, FieldValues, UseFormReturn } from 'react-hook-form';
import { errorIdFor } from '../core/a11y';
import { bridgeErrors } from '../core/bridge';
import { getAtPath, isSameOrDescendant } from '../core/path';
import type { BridgeOptions, BridgeResult, FormErrorEntry, SummaryItem } from '../core/types';

export * from '../index';

/** Error `type` the bridge uses in React Hook Form, so server errors can be told apart from client ones. */
export const SERVER_ERROR_TYPE = 'server';
/** Name of the React Hook Form root error the bridge writes form-level messages to. */
export const ROOT_ERROR_NAME = 'root.server';

export type FocusTarget = 'field' | 'summary' | 'none';

export interface ApplyServerErrorsOptions extends BridgeOptions {
  /**
   * What to focus after applying errors. `"field"` (default) focuses the first errored
   * field in document order; `"summary"` focuses the summary element; `"none"` leaves focus alone.
   */
  focus?: FocusTarget;
  /** Element to focus when `focus` is `"summary"`. */
  summaryElement?: HTMLElement | null;
}

type AnyForm = UseFormReturn<FieldValues>;

function asAnyForm<T extends FieldValues>(form: UseFormReturn<T>): AnyForm {
  return form as unknown as AnyForm;
}

function hasDocument(): boolean {
  return typeof document !== 'undefined';
}

function elementFor(path: string): HTMLElement | null {
  if (!hasDocument()) return null;
  const byName = document.getElementsByName(path)[0];
  return (byName as HTMLElement | undefined) ?? null;
}

/** Sort field paths by where their inputs appear in the document. Paths without an element keep their order at the end. */
export function sortByDocumentOrder(paths: string[]): string[] {
  if (!hasDocument()) return paths;
  const withEl = paths.map((p, i) => ({ p, i, el: elementFor(p) }));
  return withEl
    .sort((a, b) => {
      if (a.el && b.el) {
        if (a.el === b.el) return a.i - b.i;
        return a.el.compareDocumentPosition(b.el) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1;
      }
      if (a.el) return -1;
      if (b.el) return 1;
      return a.i - b.i;
    })
    .map((x) => x.p);
}

/** Focus a field by path: React Hook Form's registered ref first, then an element with that `name`. */
export function focusFieldByPath<T extends FieldValues>(form: UseFormReturn<T>, path: string): void {
  const f = asAnyForm(form);
  const el = elementFor(path);
  try {
    f.setFocus(path, { shouldSelect: false });
  } catch {
    /* not registered with a ref */
  }
  if (el && hasDocument() && document.activeElement !== el) el.focus();
}

/**
 * Default `isKnownField` for React Hook Form: a path is known when the form has a value
 * for it (from `defaultValues` or input) or an element with that `name` is in the document.
 */
export function knownFieldFromForm<T extends FieldValues>(form: UseFormReturn<T>): (path: string) => boolean {
  const f = asAnyForm(form);
  return (path) => getAtPath(f.getValues(), path) !== undefined || elementFor(path) !== null;
}

/**
 * Map a server payload onto a React Hook Form instance without any React state.
 * Field errors go to `setError(path, { type: "server" })`; form-level errors go to `root.server`.
 * Entered values are never touched.
 */
export function applyServerErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  payload: unknown,
  options: ApplyServerErrorsOptions = {},
): BridgeResult {
  const f = asAnyForm(form);
  const isKnownField = options.isKnownField ?? knownFieldFromForm(form);

  let result = bridgeErrors(payload, { ...options, isKnownField });
  if (!options.fieldOrder && result.fieldOrder.length > 1) {
    result = bridgeErrors(payload, { ...options, isKnownField, fieldOrder: sortByDocumentOrder(result.fieldOrder) });
  }

  for (const path of result.fieldOrder) {
    const entry = result.fields[path];
    const types: Record<string, string> = {};
    entry.messages.forEach((m, i) => {
      types[i === 0 ? SERVER_ERROR_TYPE : `${SERVER_ERROR_TYPE}_${i}`] = m;
    });
    f.setError(path, { type: SERVER_ERROR_TYPE, message: entry.message, types });
  }

  if (result.form.length > 0) {
    f.setError(ROOT_ERROR_NAME, {
      type: SERVER_ERROR_TYPE,
      message: result.form.map((e) => e.message).join('\n'),
    });
  }

  const focus = options.focus ?? 'field';
  if (focus === 'field' && result.firstPath) {
    focusFieldByPath(form, result.firstPath);
  } else if (focus === 'summary' && options.summaryElement) {
    options.summaryElement.focus();
  }

  return result;
}

export interface UseFormErrorBridgeOptions extends ApplyServerErrorsOptions {
  /** Clear a field's server error as soon as the user edits that field. Default `true`. */
  clearOnChange?: boolean;
  /** Prefix for generated element ids. Defaults to a `useId()` based value, unique per form. */
  idPrefix?: string;
}

export interface FormErrorBridge {
  /** Apply a server error payload. Clears the previous server errors first. */
  apply(payload: unknown): BridgeResult;
  /** Remove every server error this bridge set. Client-side validation errors are left alone. */
  clear(): void;
  /** Live summary: field rows that still have an error, then form-level rows. */
  summary: SummaryItem[];
  /** Form-level errors from the last response (including errors for fields the form does not render). */
  formErrors: FormErrorEntry[];
  /** Result of the last `apply`, or `null`. */
  result: BridgeResult | null;
  /** Ref to attach to the summary container (done for you by `<ErrorSummary>`). */
  summaryRef: React.RefObject<HTMLDivElement | null>;
  /** Id of the element that holds a field's error message. */
  errorId(path: string): string;
  /** Id for the summary heading. */
  summaryTitleId: string;
  /** Props to spread on an input: `aria-invalid` and `aria-describedby`. */
  fieldProps(path: string, describedBy?: string): { 'aria-invalid': true | undefined; 'aria-describedby': string | undefined };
  /** Current error for a field (client or server), or `undefined`. */
  getError(path: string): RHFFieldError | undefined;
  /** All messages for a field, de-duplicated, in order. */
  getMessages(path: string): string[];
  /** Move focus to a field. */
  focusField(path: string): void;
}

function messagesOf(error: RHFFieldError | undefined): string[] {
  if (!error) return [];
  const fromTypes = error.types
    ? Object.values(error.types).flatMap((v) => (Array.isArray(v) ? v : [v])).filter((v): v is string => typeof v === 'string' && v !== '')
    : [];
  const all = fromTypes.length > 0 ? fromTypes : error.message ? [error.message] : [];
  return [...new Set(all)];
}

/**
 * React hook that connects server errors to a React Hook Form instance and keeps an
 * accessible summary in sync as the user fixes fields.
 *
 * @example
 * const form = useForm<Values>({ defaultValues });
 * const errors = useFormErrorBridge(form, { labels: { email: 'Email address' } });
 * const onSubmit = form.handleSubmit(async (values) => {
 *   const res = await fetch('/api/signup', { method: 'POST', body: JSON.stringify(values) });
 *   if (!res.ok) errors.apply(await readErrorBody(res));
 * });
 */
export function useFormErrorBridge<T extends FieldValues>(
  form: UseFormReturn<T>,
  options: UseFormErrorBridgeOptions = {},
): FormErrorBridge {
  const f = asAnyForm(form);
  const reactId = React.useId();
  const idPrefix = options.idPrefix ?? `feb${reactId.replace(/[^A-Za-z0-9]/g, '')}`;
  const optionsRef = React.useRef(options);
  optionsRef.current = options;

  const summaryRef = React.useRef<HTMLDivElement | null>(null);
  const serverPaths = React.useRef(new Set<string>());
  const pendingSummaryFocus = React.useRef(false);
  const [result, setResult] = React.useState<BridgeResult | null>(null);
  const [formErrors, setFormErrors] = React.useState<FormErrorEntry[]>([]);

  // Reading formState.errors subscribes this component to error changes.
  const errors = f.formState.errors;

  const clear = React.useCallback(() => {
    for (const path of serverPaths.current) {
      if (f.getFieldState(path).error?.type === SERVER_ERROR_TYPE) f.clearErrors(path);
    }
    serverPaths.current.clear();
    f.clearErrors(ROOT_ERROR_NAME);
    setResult(null);
    setFormErrors([]);
  }, [f]);

  const apply = React.useCallback(
    (payload: unknown) => {
      clear();
      const opts = optionsRef.current;
      const focus = opts.focus ?? 'field';
      const r = applyServerErrors(form, payload, { ...opts, focus: focus === 'summary' ? 'none' : focus });
      serverPaths.current = new Set(r.fieldOrder);
      pendingSummaryFocus.current = focus === 'summary';
      setResult(r);
      setFormErrors(r.form);
      return r;
    },
    [form, clear],
  );

  // Summary only exists after render, so focus it in an effect.
  React.useEffect(() => {
    if (pendingSummaryFocus.current && summaryRef.current) {
      pendingSummaryFocus.current = false;
      summaryRef.current.focus();
    }
  }, [result]);

  // Clear only the edited field's stale server error; leave other fields alone.
  React.useEffect(() => {
    if (options.clearOnChange === false) return;
    const subscription = f.watch((_values, info) => {
      const name = info?.name;
      if (!name || info.type !== 'change') return;
      for (const path of [...serverPaths.current]) {
        if (isSameOrDescendant(path, name) || isSameOrDescendant(name, path)) {
          if (f.getFieldState(path).error?.type === SERVER_ERROR_TYPE) f.clearErrors(path);
          serverPaths.current.delete(path);
        }
      }
    });
    return () => subscription.unsubscribe();
  }, [f, options.clearOnChange]);

  const getError = React.useCallback(
    (path: string) => getAtPath(errors, path) as RHFFieldError | undefined,
    [errors],
  );

  const errorId = React.useCallback((path: string) => errorIdFor(path, idPrefix), [idPrefix]);

  const summary: SummaryItem[] = [];
  if (result) {
    for (const path of result.fieldOrder) {
      const err = getError(path);
      if (err?.type !== SERVER_ERROR_TYPE) continue;
      const label = result.summary.find((item) => item.path === path)?.label ?? path;
      const text = messagesOf(err).join(' ');
      summary.push({ key: `field:${path}`, path, label, message: `${label}: ${text}` });
    }
  }
  if (result) {
    for (const item of result.summary) if (item.path === null && formErrors.length > 0) summary.push(item);
  }

  return {
    apply,
    clear,
    summary,
    formErrors,
    result,
    summaryRef,
    errorId,
    summaryTitleId: `${idPrefix}-summary-title`,
    fieldProps: (path, describedBy) => {
      const invalid = getError(path) !== undefined;
      const ids = [describedBy, invalid ? errorId(path) : undefined].filter(Boolean).join(' ');
      return { 'aria-invalid': invalid ? true : undefined, 'aria-describedby': ids || undefined };
    },
    getError,
    getMessages: (path) => messagesOf(getError(path)),
    focusField: (path) => focusFieldByPath(form, path),
  };
}

export interface ErrorSummaryProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title' | 'role'> {
  bridge: FormErrorBridge;
  /** Heading text. Default "There is a problem". */
  title?: React.ReactNode;
  /** Heading element. Default `h2`. */
  headingAs?: 'h2' | 'h3' | 'h4' | 'p';
  /** Custom row renderer. */
  renderItem?: (item: SummaryItem, focus: () => void) => React.ReactNode;
}

/**
 * Accessible error summary. Renders nothing when there are no errors.
 * Uses `role="alert"` so screen readers announce it when it appears, and links each
 * field row to its input.
 */
export function ErrorSummary({ bridge, title = 'There is a problem', headingAs = 'h2', renderItem, ...rest }: ErrorSummaryProps) {
  if (bridge.summary.length === 0) return null;
  const Heading = headingAs;
  return (
    <div {...rest} ref={bridge.summaryRef} role="alert" aria-labelledby={bridge.summaryTitleId} tabIndex={-1} data-feb-summary="">
      <Heading id={bridge.summaryTitleId}>{title}</Heading>
      <ul>
        {bridge.summary.map((item) => {
          const focus = () => (item.path ? bridge.focusField(item.path) : undefined);
          if (renderItem) return <li key={item.key}>{renderItem(item, focus)}</li>;
          return (
            <li key={item.key}>
              {item.path ? (
                <a
                  href={`#${bridge.errorId(item.path)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    focus();
                  }}
                >
                  {item.message}
                </a>
              ) : (
                item.message
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export interface FieldErrorProps extends Omit<React.HTMLAttributes<HTMLElement>, 'id'> {
  bridge: FormErrorBridge;
  name: string;
}

/**
 * Inline message for one field, rendered with the id that `fieldProps(name)` points
 * `aria-describedby` at. Several messages render as a list so each stays readable.
 */
export function FieldError({ bridge, name, ...rest }: FieldErrorProps) {
  const messages = bridge.getMessages(name);
  if (messages.length === 0) return null;
  const id = bridge.errorId(name);
  if (messages.length === 1) {
    return (
      <p {...rest} id={id} data-feb-field-error="">
        {messages[0]}
      </p>
    );
  }
  return (
    <ul {...(rest as React.HTMLAttributes<HTMLUListElement>)} id={id} data-feb-field-error="">
      {messages.map((m) => (
        <li key={m}>{m}</li>
      ))}
    </ul>
  );
}
