// Reads a sensor's measurements from the database.
import { query } from '../lib/db.mjs';

const DEFAULT_LIMIT = 100;

// The index on (sensor_id, measured_at) finds the sensor's rows in the range already in time
// order: read backwards, it gives the newest first and stops after :limit rows.
const HISTORY = `
  SELECT sensor_id, sensor_type, value, unit, lat, lon, delta, anomaly,
         to_char(measured_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS measured_at
  FROM measurements
  WHERE sensor_id = :sensor_id
    AND measured_at >= CAST(:from AS timestamptz)
    AND measured_at <= CAST(:to AS timestamptz)
  ORDER BY measured_at DESC
  LIMIT :limit`;

// Newest first. Without from or to the range is open: -infinity and infinity are valid
// Postgres timestamps.
export async function findHistory(sensorId, { from, to, limit }) {
  const { rows } = await query(HISTORY, {
    sensor_id: sensorId,
    from: from ?? '-infinity',
    to: to ?? 'infinity',
    limit: Number(limit ?? DEFAULT_LIMIT),
  });
  return rows.map(toMeasurement);
}

// Same shape as the message the sensor sent, plus what processing added.
function toMeasurement(row) {
  return {
    sensor_id: row.sensor_id,
    sensor_type: row.sensor_type,
    value: row.value,
    unit: row.unit,
    location: { lat: row.lat, lon: row.lon },
    measured_at: row.measured_at,
    delta: row.delta ?? null,
    anomaly: row.anomaly ?? null,
  };
}
