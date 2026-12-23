alter table invoices add column if not exists due_date text not null default '2026-12-30';
