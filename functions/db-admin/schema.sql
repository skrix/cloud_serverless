-- One table for all sensor types: the fields are the same, sensor_type tells them apart.
CREATE TABLE IF NOT EXISTS measurements (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  sensor_id    text             NOT NULL,
  sensor_type  text             NOT NULL,
  value        double precision NOT NULL,
  unit         text             NOT NULL,
  lat          double precision NOT NULL,
  lon          double precision NOT NULL,
  measured_at  timestamptz      NOT NULL,
  delta        double precision,            -- change from the previous measurement (light)
  anomaly      text,                        -- why the value is unusual; NULL = normal
  object_key   text,                        -- camera: the image in S3
  processed_at timestamptz      NOT NULL DEFAULT now(),

  -- Idempotency: a sensor has one measurement per moment, so a redelivered message is rejected.
  -- The index behind it also serves history queries: WHERE sensor_id = ? AND measured_at BETWEEN.
  CONSTRAINT measurements_sensor_time UNIQUE (sensor_id, measured_at)
);

-- Added with the camera (task 7): a table created before it gets the column.
ALTER TABLE measurements ADD COLUMN IF NOT EXISTS object_key text;
