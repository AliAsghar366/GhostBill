---
inclusion: always
---
# Tech stack and conventions

- Next.js 16 (App Router, Turbopack). `src/proxy.ts` replaces middleware; `params` is a Promise.
  This version has breaking changes: read `node_modules/next/dist/docs/` before writing Next.js code (see AGENTS.md).
- TypeScript, Tailwind CSS v4 with CSS-variable tokens in `src/app/globals.css`.
- Supabase (Auth + Postgres + RLS) via `@supabase/ssr`. Use only the publishable/anon key.
  NEVER use or commit a service-role key. All data access runs as the signed-in user.
- Schema changes go in a new file under `supabase/migrations/` (never edit an applied migration) and need a rollback note in `supabase/ROLLBACK.md`.
- Every new table needs RLS enabled and owner-only policies, plus a cross-user access test.
- Env var names only in docs: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never print values.
- Design: glass panels, AWS-style navy and orange palette, Bricolage Grotesque / Manrope / JetBrains Mono.
