---
inclusion: always
---
# Repository structure

- `src/lib/csv/` CSV parsing and column mapping
- `src/lib/detection/` merchant normalization and recurring detection (pure functions)
- `src/lib/drafts/` template-based cancellation drafts
- `src/lib/server/` analysis pipeline and queries (server only)
- `src/lib/api/http.ts` `route()` wrapper: server-verified user, safe error responses
- `src/app/api/**` route handlers; `src/app/app/**` signed-in pages
- `src/components/` UI; `supabase/migrations/` SQL; `tests/` Vitest (example and property-based)
