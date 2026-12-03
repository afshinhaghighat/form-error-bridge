export {
  bridgeErrors,
  extractErrors,
  resolveMessage,
  readErrorBody,
  joinAsSentences,
  DEFAULT_FALLBACK_MESSAGE,
  DEFAULT_FORM_FALLBACK_MESSAGE,
  DEFAULT_FORM_LEVEL_KEYS,
} from './core/bridge';
export {
  defineAdapter,
  detectAdapter,
  defaultAdapters,
  normalizedAdapter,
  problemDetailsAdapter,
  jsonApiAdapter,
  fastApiAdapter,
  zodAdapter,
  zodFlattenedAdapter,
  laravelAdapter,
  messageAdapter,
  drfAdapter,
} from './core/adapters';
export {
  normalizePath,
  pathSegments,
  toJsonPointer,
  ancestorPaths,
  isSameOrDescendant,
  getAtPath,
  humanizePath,
} from './core/path';
export { errorIdFor } from './core/a11y';
export type { RawPath } from './core/path';
export type {
  Adapter,
  RawError,
  MessageContext,
  MessageResolver,
  FieldErrorEntry,
  FormErrorEntry,
  SummaryItem,
  BridgeResult,
  BridgeOptions,
} from './core/types';
