CREATE TABLE airports (
  id bigint PRIMARY KEY,
  code text NOT NULL UNIQUE,
  city text NOT NULL,
  lat real NOT NULL,
  lng real NOT NULL
);

CREATE TABLE aircraft (
  id bigint PRIMARY KEY,
  tail text NOT NULL UNIQUE,
  model text NOT NULL,
  seats integer NOT NULL
);

-- aircraft_id has no foreign key yet. Draw one on the canvas.
CREATE TABLE flights (
  id bigint PRIMARY KEY,
  number text NOT NULL,
  departs_from bigint NOT NULL REFERENCES airports (id),
  arrives_at bigint NOT NULL REFERENCES airports (id),
  aircraft_id bigint NOT NULL,
  departs timestamptz NOT NULL,
  status text NOT NULL
);

CREATE TABLE passengers (
  id bigint PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL,
  tier text NOT NULL
);

CREATE TABLE bookings (
  id bigint PRIMARY KEY,
  flight_id bigint NOT NULL REFERENCES flights (id),
  passenger_id bigint NOT NULL REFERENCES passengers (id),
  seat text NOT NULL,
  fare numeric(8, 2) NOT NULL
);

CREATE TABLE bags (
  id bigint PRIMARY KEY,
  booking_id bigint NOT NULL REFERENCES bookings (id),
  tag text NOT NULL,
  weight_kg numeric(4, 1) NOT NULL,
  status text NOT NULL
);
