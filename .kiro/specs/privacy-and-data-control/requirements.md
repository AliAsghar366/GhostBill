# Requirements: Privacy and data control

### Requirement 1: Owner-only data
1. WHEN a signed-in user queries any table THEN the system SHALL return only rows they own.
2. WHEN a user tries to insert a child row that references another user's parent THEN the system SHALL reject it.
3. The anonymous role SHALL have no table access.
4. The system SHALL NOT use a service-role key.

### Requirement 2: Data minimisation
1. WHEN analysis succeeds THEN the system SHALL delete the stored raw CSV text.
2. The system SHALL reject files over 2 MB or 5,000 rows.

### Requirement 3: User control
1. The user SHALL be able to delete a single statement; subscriptions SHALL be recalculated from the remaining data.
2. The user SHALL be able to delete all their data while keeping their account.

### Requirement 4: Honest copy
1. Privacy statements shown in the UI SHALL describe actual behaviour.
2. Drafts SHALL be marked sent only by an explicit user action.
