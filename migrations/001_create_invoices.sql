create table if not exists invoices (
  id text primary key,
  client_name text not null,
  issuer_name text not null,
  issuer_address text not null,
  asset_code text not null,
  asset_issuer text,
  line_items text not null,
  splits text not null,
  total text not null,
  memo_hash text not null,
  canonical_json text not null,
  status text not null default 'PENDING',
  tx_hash text,
  ledger bigint,
  paid_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists invoices_status_idx on invoices (status);
create index if not exists invoices_memo_hash_idx on invoices (memo_hash);
create index if not exists invoices_created_at_idx on invoices (created_at desc);
