-- Who put money into which order's deposit. Written after reading it back from the chain, like `members`.
create table backers (
  order_id bigint not null references orders (id),
  person text not null references people (address),
  primary key (order_id, person)
);
create index on backers (person);
