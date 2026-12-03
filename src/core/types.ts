import type { RawPath } from './path';

/**
 * One error as an adapter extracts it from a server payload, before any
 * path normalization or message resolution.
 */
export interface RawError {
  /** Where the error points. `null`/`undefined`/empty means the whole form. */
  path?: RawPath;
  /** Machine-readable code, e.g. `"too_small"`, `"taken"`, `"invalid_email"`. */
  code?: string;
  /** Human-readable text the server sent, if any. */
  message?: string;
  /** Extra values for message templates, e.g. `{ min: 3 }`. */
  params?: Record<string, unknown>;
}

/**
 * An adapter recognizes one server error format and flattens it into `RawError`s.
 * `match` should be cheap and strict enough not to claim payloads from other formats.
 */
export interface Adapter {
  name: string;
  match(payload: unknown): boolean;
  extract(payload: unknown): RawError[];
}

/** Values available to a message template or message function. */
export interface MessageContext {
  code: string;
  /** Normalized dotted path, or `null` for form-level errors. */
  path: string | null;
  /** Readable label for the field, from `labels` or derived from the path. */
  label: string;
  /** The server's own text, if any. */
  serverMessage?: string;
  params: Record<string, unknown>;
}

export type MessageResolver = string | ((ctx: MessageContext) => string | undefined);

/** A field-level error after normalization. */
export interface FieldErrorEntry {
  /** Dotted path of the field the error is attached to (React Hook Form format). */
  path: string;
  /** De-duplicated messages in server order. */
  messages: string[];
  /** Codes in the same order as `messages`. */
  codes: string[];
  /** All messages combined into one string, ready to render inline. */
  message: string;
  /** Original paths the server sent that were attached here (differs from `path` when bubbled to an ancestor). */
  sourcePaths: string[];
}

/** An error that belongs to the whole submission rather than to one rendered field. */
export interface FormErrorEntry {
  /** Normalized path the server sent if it pointed at a field this form does not render, else `null`. */
  path: string | null;
  code: string;
  message: string;
}

/** One row of the error summary. */
export interface SummaryItem {
  /** Stable key for rendering lists. */
  key: string;
  /** Field path to jump to, or `null` for a form-level row. */
  path: string | null;
  /** Field label, or `null` for a form-level row. */
  label: string | null;
  /** Text to show, prefixed with the field label (`"Email: Already taken."`) for field rows and unknown fields. */
  message: string;
}

export interface BridgeResult {
  /** Errors keyed by the dotted path of a field the form renders. */
  fields: Record<string, FieldErrorEntry>;
  /** Field paths in the order they should be presented. */
  fieldOrder: string[];
  /** Form-level errors, including errors for fields the form does not render. */
  form: FormErrorEntry[];
  /** Everything above as one ordered list: fields first, then form-level rows. */
  summary: SummaryItem[];
  /** First field to focus, or `null` if there are no field errors. */
  firstPath: string | null;
  /** Name of the adapter that understood the payload, or `null` if none did. */
  adapter: string | null;
  hasErrors: boolean;
}

export interface BridgeOptions {
  /**
   * Adapter or ordered list of adapters to try. The first one whose `match`
   * returns true wins. Defaults to `defaultAdapters`.
   */
  adapters?: Adapter | ReadonlyArray<Adapter>;
  /** Message per error code. Strings can use `{label}`, `{path}`, `{code}` and any param, e.g. `"Must be at least {min} characters"`. */
  messages?: Record<string, MessageResolver>;
  /** Labels for fields, used in the summary and in templates. */
  labels?: Record<string, string> | ((path: string) => string | undefined);
  /** Use the server's text when no `messages` entry matches the code. Default `true`. */
  useServerMessages?: boolean;
  /** Shown for a field error with an unknown code and no usable server text. */
  fallbackMessage?: string;
  /** Shown when the payload is not recognized at all, or a form-level error has no text. */
  formFallbackMessage?: string;
  /**
   * Tells the bridge which paths the form renders. Errors for other paths bubble
   * to the nearest known ancestor, or become form-level summary rows.
   * Default: every path is known.
   */
  isKnownField?: (path: string) => boolean;
  /** Rename server paths before matching, e.g. `{ user_email: 'email' }` or a function. */
  pathMap?: Record<string, string> | ((path: string) => string | null | undefined);
  /** Top-level keys that mean "the whole form". */
  formLevelKeys?: ReadonlyArray<string>;
  /** Order fields by this list (e.g. DOM order) instead of server order. */
  fieldOrder?: ReadonlyArray<string>;
  /** Combine several messages for one field. Default: sentences joined with a space. */
  joinMessages?: (messages: string[]) => string;
}
