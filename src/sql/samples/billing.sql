CREATE TABLE users (
  id bigint PRIMARY KEY,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL
);

CREATE TABLE organizations (
  id bigint PRIMARY KEY,
  name text NOT NULL,
  owner_id bigint NOT NULL REFERENCES users (id)
);

CREATE TABLE memberships (
  id bigint PRIMARY KEY,
  organization_id bigint NOT NULL REFERENCES organizations (id),
  user_id bigint NOT NULL REFERENCES users (id),
  invited_by bigint REFERENCES users (id),
  role varchar(20) NOT NULL
);

CREATE TABLE plans (
  id bigint PRIMARY KEY,
  name text NOT NULL UNIQUE,
  price numeric(10, 2) NOT NULL
);

CREATE TABLE subscriptions (
  id bigint PRIMARY KEY,
  organization_id bigint NOT NULL,
  plan_id bigint NOT NULL,
  status varchar(20) NOT NULL,
  started_on date NOT NULL,
  FOREIGN KEY (organization_id) REFERENCES organizations (id),
  FOREIGN KEY (plan_id) REFERENCES plans (id)
);

CREATE TABLE invoices (
  id bigint PRIMARY KEY,
  subscription_id bigint NOT NULL,
  amount numeric(10, 2) NOT NULL,
  due_on date NOT NULL,
  paid_at timestamptz
);

ALTER TABLE invoices
  ADD FOREIGN KEY (subscription_id) REFERENCES subscriptions (id);
