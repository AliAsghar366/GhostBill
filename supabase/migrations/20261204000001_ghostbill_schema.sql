-- GhostBill core schema. Every user-data table has RLS enabled and owner-only policies.
-- Rollback: see supabase/ROLLBACK.md (drops are listed there; nothing here is destructive to existing data).

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type public.cadence as enum ('weekly','monthly','quarterly','annual');
create type public.confidence_level as enum ('high','medium','low');
create type public.subscription_status as enum ('active','needs_review','dismissed');
create type public.cancellation_status as enum ('not_started','draft_ready','sent_by_user','cancellation_confirmed');
create type public.statement_status as enum ('uploaded','analyzed','failed');
create type public.draft_type as enum ('cancellation_email','refund_request','cancellation_steps');
create type public.draft_status as enum ('draft_ready','sent_by_user');
create type public.alert_status as enum ('new','reviewed','dismissed');

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (char_length(display_name) <= 100),
  preferred_currency char(3) not null default 'USD' check (preferred_currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated before update on public.profiles for each row execute function public.set_updated_at();

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;
revoke all on function public.handle_new_user() from public, anon, authenticated;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- statements ----------
create table public.statements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  filename text not null check (char_length(filename) between 1 and 255),
  status public.statement_status not null default 'uploaded',
  row_count integer not null default 0 check (row_count >= 0),
  imported_count integer not null default 0 check (imported_count >= 0),
  currency_hint char(3),
  warnings jsonb not null default '[]'::jsonb,
  -- Raw CSV text is kept only until analysis succeeds, then set to null (data minimisation).
  raw_csv text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index statements_user_idx on public.statements (user_id, created_at desc);

-- ---------- transactions ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.statements(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  raw_description text not null check (char_length(raw_description) <= 300),
  normalized_merchant text not null,
  amount numeric(14,2) not null,           -- positive = charge (money out), negative = refund/credit
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  transaction_date date not null,
  fingerprint text not null,
  created_at timestamptz not null default now(),
  unique (user_id, fingerprint)
);
create index transactions_user_date_idx on public.transactions (user_id, transaction_date);
create index transactions_statement_idx on public.transactions (statement_id);
create index transactions_user_merchant_idx on public.transactions (user_id, normalized_merchant, currency);

-- ---------- subscriptions ----------
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null,
  display_name text not null,
  currency char(3) not null check (currency ~ '^[A-Z]{3}$'),
  cadence public.cadence not null,
  estimated_amount numeric(14,2) not null check (estimated_amount >= 0),
  monthly_equivalent numeric(14,4) not null check (monthly_equivalent >= 0),
  annualized_cost numeric(14,2) not null check (annualized_cost >= 0),
  confidence public.confidence_level not null,
  status public.subscription_status not null default 'active',
  cancellation_status public.cancellation_status not null default 'not_started',
  cancellation_confirmed_at timestamptz,
  observation_count integer not null check (observation_count >= 1),
  first_seen date not null,
  last_seen date not null,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, merchant_key, currency)
);
create index subscriptions_user_idx on public.subscriptions (user_id, status);
create trigger subscriptions_updated before update on public.subscriptions for each row execute function public.set_updated_at();

create table public.subscription_transactions (
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  match_reason text not null default 'recurring pattern',
  primary key (subscription_id, transaction_id)
);
create index subscription_transactions_txn_idx on public.subscription_transactions (transaction_id);

-- ---------- price alerts ----------
create table public.price_alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  previous_amount numeric(14,2) not null,
  latest_amount numeric(14,2) not null,
  difference numeric(14,2) not null,
  percentage numeric(8,2) not null,
  previous_date date not null,
  observed_at date not null,
  status public.alert_status not null default 'new',
  created_at timestamptz not null default now(),
  unique (subscription_id, observed_at, latest_amount)
);
create index price_alerts_user_idx on public.price_alerts (user_id, status);
create index price_alerts_sub_idx on public.price_alerts (subscription_id);

-- ---------- cancellation drafts ----------
create table public.cancellation_drafts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  subscription_id uuid not null references public.subscriptions(id) on delete cascade,
  draft_type public.draft_type not null,
  subject text not null check (char_length(subject) <= 300),
  body text not null check (char_length(body) <= 10000),
  provenance text not null default '',
  status public.draft_status not null default 'draft_ready',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subscription_id, draft_type)
);
create index drafts_user_idx on public.cancellation_drafts (user_id);
create trigger drafts_updated before update on public.cancellation_drafts for each row execute function public.set_updated_at();

-- ---------- audit trail ----------
create table public.user_activity (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  entity_type text not null,
  entity_id uuid,
  action text not null,
  created_at timestamptz not null default now()
);
create index user_activity_user_idx on public.user_activity (user_id, created_at desc);

-- ---------- RLS ----------
alter table public.profiles enable row level security;
alter table public.statements enable row level security;
alter table public.transactions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_transactions enable row level security;
alter table public.price_alerts enable row level security;
alter table public.cancellation_drafts enable row level security;
alter table public.user_activity enable row level security;

-- profiles: id is the owner key
create policy profiles_select on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_insert on public.profiles for insert to authenticated with check (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_delete on public.profiles for delete to authenticated using (id = (select auth.uid()));

-- statements
create policy statements_select on public.statements for select to authenticated using (user_id = (select auth.uid()));
create policy statements_insert on public.statements for insert to authenticated with check (user_id = (select auth.uid()));
create policy statements_update on public.statements for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy statements_delete on public.statements for delete to authenticated using (user_id = (select auth.uid()));

-- transactions: parent statement must also belong to the caller
create policy transactions_select on public.transactions for select to authenticated using (user_id = (select auth.uid()));
create policy transactions_insert on public.transactions for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.statements s where s.id = statement_id and s.user_id = (select auth.uid()))
);
create policy transactions_update on public.transactions for update to authenticated using (user_id = (select auth.uid())) with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.statements s where s.id = statement_id and s.user_id = (select auth.uid()))
);
create policy transactions_delete on public.transactions for delete to authenticated using (user_id = (select auth.uid()));

-- subscriptions
create policy subscriptions_select on public.subscriptions for select to authenticated using (user_id = (select auth.uid()));
create policy subscriptions_insert on public.subscriptions for insert to authenticated with check (user_id = (select auth.uid()));
create policy subscriptions_update on public.subscriptions for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy subscriptions_delete on public.subscriptions for delete to authenticated using (user_id = (select auth.uid()));

-- subscription_transactions: both sides must be owned by the caller
create policy sub_txn_select on public.subscription_transactions for select to authenticated using (
  exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
);
create policy sub_txn_insert on public.subscription_transactions for insert to authenticated with check (
  exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
  and exists (select 1 from public.transactions t where t.id = transaction_id and t.user_id = (select auth.uid()))
);
create policy sub_txn_delete on public.subscription_transactions for delete to authenticated using (
  exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
);

-- price_alerts
create policy alerts_select on public.price_alerts for select to authenticated using (user_id = (select auth.uid()));
create policy alerts_insert on public.price_alerts for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
);
create policy alerts_update on public.price_alerts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy alerts_delete on public.price_alerts for delete to authenticated using (user_id = (select auth.uid()));

-- cancellation_drafts
create policy drafts_select on public.cancellation_drafts for select to authenticated using (user_id = (select auth.uid()));
create policy drafts_insert on public.cancellation_drafts for insert to authenticated with check (
  user_id = (select auth.uid())
  and exists (select 1 from public.subscriptions s where s.id = subscription_id and s.user_id = (select auth.uid()))
);
create policy drafts_update on public.cancellation_drafts for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy drafts_delete on public.cancellation_drafts for delete to authenticated using (user_id = (select auth.uid()));

-- user_activity: append-only for the user
create policy activity_select on public.user_activity for select to authenticated using (user_id = (select auth.uid()));
create policy activity_insert on public.user_activity for insert to authenticated with check (user_id = (select auth.uid()));

-- Anonymous visitors get no table access at all.
revoke all on all tables in schema public from anon;
