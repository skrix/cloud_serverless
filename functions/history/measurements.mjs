// Reads a sensor's processed measurements from Aurora.
import { query } from '../lib/db.mjs';
import { DEFAULT_LIMIT } from '../lib/history-params.mjs';
import { imageUrl } from './images.mjs';

// The index on (sensor_id, measured_at) holds the sensor's rows
// in time order. Read backwards, it gives the newest first
// and stops after :limit rows.
const HISTORY = `
  SELECT sensor_id, sensor_type, value, unit, lat, lon, delta, anomaly, object_key,
         to_char(measured_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS measured_at
  FROM measurements
  WHERE sensor_id = :sensor_id
    AND measured_at >= CAST(:from AS timestamptz)
    AND measured_at <= CAST(:to AS timestamptz)
  ORDER BY measured_at DESC
  LIMIT :limit`;

// Without from or to the range is open:
// -infinity and infinity are valid Postgres timestamps.
export async function findHistory(sensorId, { from, to, limit }) {
  const { rows } = await query(HISTORY, {
    sensor_id: sensorId,
    from: from ?? '-infinity',
    to: to ?? 'infinity',
    limit: Number(limit ?? DEFAULT_LIMIT),
  });
  return Promise.all(rows.map(toMeasurement));
}

// Same shape as the sensor's message,
// plus what processing added.
// A camera's measurement also gets a URL to read its image.
async function toMeasurement(row) {
  const measurement = {
    sensor_id: row.sensor_id,
    sensor_type: row.sensor_type,
    value: row.value,
    unit: row.unit,
    location: { lat: row.lat, lon: row.lon },
    measured_at: row.measured_at,
    delta: row.delta ?? null,
    anomaly: row.anomaly ?? null,
  };
  if (row.object_key) {
    measurement.object_key = row.object_key;
    measurement.image_url = await imageUrl(row.object_key);
  }
  return measurement;
}
