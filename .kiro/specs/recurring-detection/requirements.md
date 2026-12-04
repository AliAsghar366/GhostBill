# Requirements: Recurring charge detection

## Introduction
GhostBill finds repeating charges in an uploaded statement using deterministic, explainable rules.

### Requirement 1: Cadence detection
**User story:** As a user, I want repeating charges found automatically, so that I can see what I pay for regularly.

1. WHEN a merchant has charges whose median gap is 6-8, 27-34, 84-98 or 350-380 days THEN the system SHALL classify it as weekly, monthly, quarterly or annual.
2. WHEN fewer than 75% of the gaps fall inside the cadence window THEN the system SHALL NOT report a subscription.
3. WHEN several charges occur on one day THEN the system SHALL count them as one observation.

### Requirement 2: Exclude variable spend
1. WHEN max amount / min amount - 1 exceeds 0.5 THEN the system SHALL NOT report a subscription.
2. WHEN a transaction amount is zero or negative (refund or credit) THEN the system SHALL ignore it for detection.

### Requirement 3: Money correctness
1. The system SHALL use decimal arithmetic for all amounts.
2. The system SHALL group by merchant AND currency and SHALL NOT combine amounts across currencies.
3. The annualized cost SHALL equal 12 times the monthly equivalent (weekly x 52/12, monthly x 1, quarterly / 3, annual / 12), within rounding of 0.01.

### Requirement 4: Price alerts
1. WHEN earlier charges are stable and the latest charge is at least 3% and at least 0.50 higher THEN the system SHALL raise one possible price increase alert.
2. The alert wording SHALL say "possible" and mention that tax, usage or plan changes can explain it.

### Requirement 5: Determinism and idempotency
1. Given the same transactions in any order, the system SHALL return the same subscriptions.
2. Re-uploading the same file SHALL import zero new transactions and SHALL NOT duplicate subscriptions or alerts.

### Requirement 6: Explainability
1. Every subscription SHALL expose the matched dates, amounts, median interval, interval consistency and human-readable reasons.
2. WHEN confidence is low THEN the system SHALL mark it Needs review and exclude it from totals.
