CREATE TABLE ambulances (
  id             SERIAL PRIMARY KEY,
  vehicle_number TEXT NOT NULL UNIQUE,
  type           TEXT NOT NULL CHECK (type IN ('BLS', 'ALS')),
  latitude       DOUBLE PRECISION NOT NULL,
  longitude      DOUBLE PRECISION NOT NULL,
  status         TEXT NOT NULL DEFAULT 'available'
                 CHECK (status IN ('available', 'busy'))
);

CREATE TABLE bookings (
  id                   SERIAL PRIMARY KEY,
  patient_name         TEXT NOT NULL,
  phone                TEXT NOT NULL,
  pickup_latitude      DOUBLE PRECISION NOT NULL,
  pickup_longitude     DOUBLE PRECISION NOT NULL,
  destination_hospital TEXT NOT NULL,
  priority             TEXT NOT NULL CHECK (priority IN ('critical', 'urgent', 'normal')),
  status               TEXT NOT NULL DEFAULT 'requested'
                       CHECK (status IN ('requested', 'assigned', 'en_route', 'at_pickup',
                                         'to_hospital', 'completed', 'cancelled')),
  ambulance_id         INTEGER REFERENCES ambulances (id),
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Safety net: one ambulance can never be on two active bookings
CREATE UNIQUE INDEX one_active_booking_per_ambulance
  ON bookings (ambulance_id)
  WHERE status IN ('assigned', 'en_route', 'at_pickup', 'to_hospital');

-- One row per status change, with its time
CREATE TABLE booking_status_history (
  id         SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings (id),
  status     TEXT NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Events waiting to be sent to the queue (sent_at is NULL until sent)
CREATE TABLE outbox (
  id         SERIAL PRIMARY KEY,
  payload    JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at    TIMESTAMPTZ
);
