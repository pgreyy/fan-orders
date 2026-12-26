-- People who log in with Google, and the account Privy keeps for each of them.
-- Written only after the server has checked Privy's login token.
create table google (
  privy_user text primary key,
  address text not null unique,
  created_at timestamptz not null default now()
);
