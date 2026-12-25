-- The contract holds the truth about money, places, status, records and dates.
-- These tables hold only what the chain cannot.

create table people (
  address text primary key,
  name text not null check (char_length(name) between 1 and 14),
  look text not null,
  currency text not null default 'USD',
  seeded boolean not null default false,
  created_at timestamptz not null default now()
);

-- Coming up: shown first, not on the contract yet.
create table releases (
  id bigint generated always as identity primary key,
  title text not null,
  city text not null,
  art text,
  photos jsonb not null default '[]',
  opens_on date not null,
  organiser text references people (address),
  draft jsonb,
  wanted_id bigint,
  order_id bigint,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table wanted (
  id bigint generated always as identity primary key,
  title text not null,
  city text not null,
  art text,
  photo text,
  added_by text references people (address),
  order_id bigint,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- One row per person and thing. Every number of fans shown is a count of these.
create table wants (
  kind text not null check (kind in ('release', 'wanted')),
  thing_id bigint not null,
  person text not null references people (address),
  created_at timestamptz not null default now(),
  primary key (kind, thing_id, person)
);

create table orders (
  id bigint primary key,
  organiser text not null references people (address),
  title text not null,
  city text not null,
  link text,
  art text,
  photos jsonb not null default '[]',
  join_deadline timestamptz not null,
  release_id bigint,
  wanted_id bigint,
  seeded boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index on orders (join_deadline) where not hidden;
create index on orders (organiser);

create table order_items (
  order_id bigint not null references orders (id),
  position int not null,
  name text not null,
  primary key (order_id, position)
);

-- Which people are in which order. Written after reading it back from the chain.
create table members (
  order_id bigint not null references orders (id),
  person text not null references people (address),
  joined_at timestamptz not null default now(),
  primary key (order_id, person)
);
create index on members (person);

-- Updates, questions, and the private receipt, box photo and report files.
create table posts (
  id bigint generated always as identity primary key,
  order_id bigint not null references orders (id),
  kind text not null check (kind in ('update', 'question', 'receipt', 'box', 'report')),
  person text not null references people (address),
  body text not null default '',
  file text,
  sha256 text,
  answer text,
  answered_at timestamptz,
  created_at timestamptz not null default now()
);
create index on posts (order_id, created_at desc);

-- Encrypted with AES-256-GCM. Deleted when the order closes.
create table addresses (
  order_id bigint not null references orders (id),
  person text not null references people (address),
  sealed text not null,
  primary key (order_id, person)
);

create table parcels (
  order_id bigint not null references orders (id),
  person text not null references people (address),
  carrier text not null,
  number text not null,
  created_at timestamptz not null default now(),
  primary key (order_id, person)
);

create table news (
  id bigint generated always as identity primary key,
  person text not null references people (address),
  body text not null,
  href text not null,
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
create index on news (person, created_at desc);

create table sessions (
  token_hash text primary key,
  person text not null references people (address),
  expires_at timestamptz not null
);

create table challenges (
  id text primary key,
  challenge text not null,
  expires_at timestamptz not null
);

create table faucet (
  person text primary key,
  last_at timestamptz not null default now(),
  times int not null default 1
);

create table limits (
  key text primary key,
  window_start timestamptz not null default now(),
  hits int not null default 1
);
