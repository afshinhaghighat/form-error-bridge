# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Demo: refreshed color palette and typography.
- Demo: icons now come from Lucide.

## [0.1.0] - 2026-12-03

### Added

- `bridgeErrors()`: maps any supported server error payload to field errors, form-level errors, an ordered summary and the first field to focus.
- Auto-detected adapters for RFC 9457 / RFC 7807 Problem Details (including ASP.NET `ValidationProblemDetails`), JSON:API, Laravel and Rails error bags, Django REST Framework, FastAPI / Pydantic, Zod issues, Zod `flatten()`, a normalized list format and generic `{ message }` envelopes.
- `defineAdapter()` and `detectAdapter()` for custom formats.
- Path normalization for dot, bracket, PHP-style, JSON Pointer, JSON Pointer fragment, JSONPath and segment-array notations.
- Errors for unrendered paths move up to the nearest rendered ancestor, or become labelled form-level rows.
- Message resolution with per-code templates and functions, an optional server-text mode, and safe fallbacks for unknown codes and unrecognized payloads.
- De-duplication and sentence joining for repeated errors on one field.
- `readErrorBody()` for reading `fetch` responses safely.
- React Hook Form integration (`form-error-bridge/react-hook-form`): `useFormErrorBridge`, `applyServerErrors`, `<ErrorSummary>` and `<FieldError>`, with `aria-describedby` and `aria-invalid` wiring, focus on the first errored field in document order (or on the summary), and per-field clearing of stale server errors.
- Live demo on GitHub Pages, a runnable example, and an install smoke test in a clean consumer project.

[Unreleased]: https://github.com/afshinhaghighat/form-error-bridge/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/afshinhaghighat/form-error-bridge/releases/tag/v0.1.0
