// Saves processed measurements to the database.
import { query } from '../lib/db.mjs';

// ON CONFLICT DO NOTHING makes saving idempotent:
// a message delivered twice hits the unique (sensor_id, measured_at)
// and inserts nothing.
const INSERT = `
  INSERT INTO measurements (sensor_id, sensor_type, value, unit, lat, lon,
                            measured_at, delta, anomaly, object_key)
  VALUES (:sensor_id, :sensor_type, :value, :unit, :lat, :lon,
          CAST(:measured_at AS timestamptz), :delta, :anomaly, :object_key)
  ON CONFLICT (sensor_id, measured_at) DO NOTHING`;

// The table row: the message's fields,
// with value and unit as processing returned them.
export function toRow(message, { value, unit, delta, anomaly }) {
  return {
    sensor_id: message.sensor_id,
    sensor_type: message.sensor_type,
    value,
    unit,
    lat: message.location.lat,
    lon: message.location.lon,
    measured_at: message.measured_at,
    delta,
    anomaly,
    object_key: message.object_key, // camera only
  };
}

// Returns whether a row was inserted;
// false means the message was already saved.
export async function save(row) {
  const { rowCount } = await query(INSERT, row);
  return rowCount === 1;
}
