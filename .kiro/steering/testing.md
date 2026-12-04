---
inclusion: fileMatch
fileMatchPattern: "{src/lib/**/*.ts,tests/**/*.ts}"
---
# Testing guidance

- Run `npm test` after changing anything in `src/lib/`.
- Detection and parsing are pure functions: prefer property-based tests (fast-check) for invariants
  (determinism, order independence, no currency mixing, annualized = 12 x monthly, round-trips).
- Keep example-based tests for concrete regressions (for example "CITY POWER & LIGHT").
- A failing property is a finding: fix the code or, if the spec is wrong, update the spec first.
