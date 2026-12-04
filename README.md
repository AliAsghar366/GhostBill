# GhostBill

Upload a bank/card CSV → discover recurring charges → understand cost and possible price increases → get editable cancellation/refund drafts → track confirmed savings.

Stack: Next.js (App Router, TypeScript, Tailwind) · Supabase Auth + Postgres (RLS) · Vercel.

## Run locally
```bash
npm install
cp .env.example .env.local   # fill in NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
npm run dev                  # http://localhost:3000
npm test                     # unit tests (CSV parsing, detection, fixtures)
npm run lint && npm run build
```

## Environment variables (names only)
| Name | Where | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | client + server | Public project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | client + server | Publishable key; data is protected by RLS |

GhostBill never uses a service-role key: every data operation runs as the signed-in user under RLS. No AI provider is used.

## Database
Versioned SQL lives in `supabase/migrations/`. Apply with the Supabase CLI (`supabase db push`) or the dashboard SQL editor. Rollback notes: `supabase/ROLLBACK.md`.
Auth: add the site URL(s) and `<site>/auth/callback` to Supabase → Authentication → URL Configuration.

## Architecture
- `src/lib/csv` – maintained-parser (Papa Parse) wrapper, column mapping, date/amount normalisation
- `src/lib/detection` – deterministic merchant normalisation + recurring/price-increase detection (pure, tested)
- `src/lib/drafts` – template-based cancellation/refund drafts (no invented contact details)
- `src/lib/server/analyze.ts` – idempotent persistence of analysis results
- `src/app/api/**` – validated, authorised route handlers with structured errors
- Raw CSV text is held on `statements.raw_csv` only until analysis succeeds, then nulled.

## Limits / non-goals
No bank connection, no sending email, no automatic cancellation; savings count only after the user confirms a cancellation; recurring detections are estimates.

## Kiro workspace

The `.kiro/` folder holds the project's Kiro configuration:

- `steering/` product rules, tech conventions, structure and testing guidance (the first three always included, `testing.md` only when `src/lib` or `tests` files are in play)
- `specs/recurring-detection/` and `specs/privacy-and-data-control/` requirements (EARS-style), design and tasks
- `hooks/` run the tests when logic changes, and check migrations for RLS
- `settings/mcp.json` Supabase and Vercel MCP servers (sign in when Kiro prompts; no secrets are stored here)
- Property-based tests (fast-check) in `tests/properties.test.ts` implement the correctness properties named in the recurring-detection design. Run everything with `npm test`.

Note: this configuration was written to be compatible with Kiro's file formats. The application itself was originally built with Claude Code, not inside Kiro.
