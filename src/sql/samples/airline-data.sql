-- Made-up data for airline.sql.
INSERT INTO airports VALUES
  (1, 'JFK', 'New York', 40.64, -73.78),
  (2, 'GRU', 'São Paulo', -23.44, -46.47),
  (3, 'CDG', 'Paris', 49.01, 2.55),
  (4, 'LHR', 'London', 51.47, -0.45),
  (5, 'HND', 'Tokyo', 35.55, 139.78),
  (6, 'NBO', 'Nairobi', -1.32, 36.93),
  (7, 'LIS', 'Lisbon', 38.77, -9.13),
  (8, 'DXB', 'Dubai', 25.25, 55.36),
  (9, 'SIN', 'Singapore', 1.36, 103.99),
  (10, 'IST', 'Istanbul', 41.28, 28.73),
  (11, 'MEX', 'Mexico City', 19.44, -99.07),
  (12, 'SYD', 'Sydney', -33.95, 151.18);

INSERT INTO aircraft VALUES
  (1, 'SD-ABK', 'Airbus A320neo', 180),
  (2, 'SD-CLM', 'Boeing 787-9', 296),
  (3, 'SD-DRT', 'Airbus A350-900', 325),
  (4, 'SD-EVA', 'Boeing 787-9', 296),
  (5, 'SD-FOX', 'Airbus A350-900ULR', 161),
  (6, 'SD-GIL', 'Embraer E195-E2', 132),
  (7, 'SD-HUG', 'Airbus A350-900', 325),
  (8, 'SD-IVY', 'Airbus A320neo', 180);

-- Three days of flights. Short routes get small planes, and the longest get the long-range A350.
INSERT INTO flights
SELECT
  i,
  'SD ' || 200 + i * 7,
  a.id,
  b.id,
  CASE
    WHEN km < 4500 THEN (ARRAY[8, 6, 1])[1 + i % 3]
    WHEN km < 13000 THEN (ARRAY[4, 7, 3, 2])[1 + i % 4]
    ELSE 5
  END,
  timestamptz '2026-12-08 08:15+00' + i * interval '95 minutes',
  (ARRAY['Boarding', 'On time', 'On time', 'Delayed', 'On time'])[1 + (i - 1) % 5]
FROM generate_series(1, 48) AS i
JOIN airports AS a ON a.id = 1 + (i * 5) % 12
JOIN airports AS b ON b.id = 1 + (i * 5 + 1 + i % 11) % 12
CROSS JOIN LATERAL (
  SELECT 6371 * acos(
    sind(a.lat) * sind(b.lat) + cosd(a.lat) * cosd(b.lat) * cosd(a.lng - b.lng)
  ) AS km
) AS distance;

INSERT INTO passengers
SELECT
  i,
  first || ' ' || last,
  lower(first) || i || '@example.com',
  (ARRAY['Member', 'Gold', 'Member', 'Silver'])[1 + i % 4]
FROM
  generate_series(1, 6000) AS i,
  LATERAL (
    SELECT
      (ARRAY['Maya', 'Omar', 'Ines', 'Kenji', 'Lena', 'Tomas', 'Amara', 'Noor', 'Felix', 'Priya', 'Jonas', 'Salma', 'Diego'])[1 + i % 13] AS first,
      (ARRAY['Hassan', 'Costa', 'Tanaka', 'Novak', 'Okafor', 'Silva', 'Berg', 'Mansour', 'Reyes', 'Moreau', 'Lindqvist'])[1 + i % 11] AS last
  ) AS names;

-- Every flight is 70 to 84% full, and nobody shares a seat.
INSERT INTO bookings
SELECT
  id,
  flight_id,
  1 + (id * 7) % 6000,
  1 + seat / 6 || substr('ABCDEF', 1 + seat % 6, 1),
  89 + (id * 137) % 900 + 0.5
FROM (
  SELECT
    row_number() OVER (ORDER BY flights.id, n) AS id,
    flights.id AS flight_id,
    ((n * 67 + flights.id * 29) % seats)::integer AS seat
  FROM flights
  JOIN aircraft ON aircraft.id = aircraft_id
  CROSS JOIN LATERAL generate_series(1, seats * (70 + flights.id * 7 % 21) / 100) AS n
) AS seats;

-- More than half the bookings have a bag, and the first one on each flight always does.
INSERT INTO bags
SELECT
  row_number() OVER (ORDER BY id),
  id,
  'SD' || 480000 + id * 37,
  8 + (id * 7) % 15 + 0.5,
  (ARRAY['Checked in', 'Loaded', 'Loaded', 'Arrived'])[1 + id % 4]
FROM bookings
WHERE id % 5 < 3 OR id IN (SELECT min(id) FROM bookings GROUP BY flight_id);
