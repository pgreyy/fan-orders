-- One delivery address per account, encrypted like the ones on orders. Only its owner can read it.
create table saved_addresses (
  person text primary key references people (address),
  sealed text not null,
  updated_at timestamptz not null default now()
);
-- What refunds are changed to when the person collects them. Dollars means they stay as they arrive.
alter table people add column receive text not null default 'USD';
