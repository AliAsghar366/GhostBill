# Tasks: Recurring charge detection

- [x] 1. Merchant normalization (Req 6) in `src/lib/detection/normalize.ts`
  - [x] 1.1 Regression: "CITY POWER & LIGHT" stays whole
- [x] 2. Detection engine (Req 1-4) in `src/lib/detection/detect.ts`
- [x] 3. Persistence and idempotent re-analysis (Req 5.2) in `src/lib/server/analyze.ts`
- [x] 4. Example-based tests in `tests/csv.test.ts` and `tests/detect.test.ts`
- [x] 5. Property-based tests P1-P6 in `tests/properties.test.ts`
- [ ] 6. Decide whether increases above 50% should still raise an alert (open question, see Known boundary)
