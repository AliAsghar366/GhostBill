# Rollback notes
The initial migration only creates new objects. To undo it on a project that holds nothing else you need (this deletes all GhostBill data — export/back up first):

```sql
drop table if exists public.user_activity, public.cancellation_drafts, public.price_alerts,
  public.subscription_transactions, public.subscriptions, public.transactions,
  public.statements, public.profiles cascade;
drop function if exists public.handle_new_user() cascade;
drop function if exists public.set_updated_at() cascade;
drop type if exists public.alert_status, public.draft_status, public.draft_type, public.statement_status,
  public.cancellation_status, public.subscription_status, public.confidence_level, public.cadence;
```
Before any risky change on a populated project, take a backup/snapshot in the Supabase dashboard (Database → Backups).
Vercel: Deployments → pick a previous production deployment → Promote / Instant Rollback.
