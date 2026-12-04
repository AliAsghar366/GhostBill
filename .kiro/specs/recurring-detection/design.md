# Design: Recurring charge detection

## Components
- `src/lib/detection/normalize.ts`: `normalizeMerchant(raw)` strips prefixes, references and masked numbers, keeps at most three words ("&" and "AND" join words and do not count).
- `src/lib/detection/detect.ts`: `detectRecurring(transactions, config)` is a pure function returning `{ subscriptions, alerts }`.
- `src/lib/server/analyze.ts`: `ingestTransactions` (upsert, ignore duplicates on `(user_id, fingerprint)`) and `runAnalysis` (reconcile subscriptions keyed by `(user_id, merchant_key, currency)`).

## Algorithm
1. Drop amounts <= 0. Group by normalized merchant + currency.
2. Sort by date; keep one observation per calendar day.
3. Median gap -> cadence window; consistency = share of gaps in window (>= 0.75).
4. Amount spread cap 0.5; confidence: high / medium / low from observations, consistency and fixed-amount share.
5. Alert when the previous amounts are stable and the latest is >= 3% and >= 0.50 higher.

## Correctness properties (tested in `tests/properties.test.ts`)
- P1 (Req 5.1): output is independent of input order.
- P2 (Req 3.2): every matched charge has the subscription's currency.
- P3 (Req 3.3): annualized = 12 x monthly, never negative.
- P4 (Req 2.2): refunds alone produce no subscription.
- P5 (Req 1.1, 3.3): a fixed monthly charge on the same day is one monthly subscription with the right annual cost.
- P6 (Req 4.1): a stable price then a 10-45% increase raises exactly one alert.

## Known boundary
Increases above 50% push the amount spread past the cap, so the group is treated as variable spend and no alert is raised.
