// SQL for the measurements table:
// creating it, and checking what is in it.
import { readFileSync } from 'node:fs';
import { query } from '../lib/db.mjs';

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

// Creates the table if it does not exist yet.
export async function createTable() {
  await query(SCHEMA);
  return 'schema applied';
}

// Rows and anomalies per sensor type.
export async function stats() {
  const { rows } = await query(`
    SELECT sensor_type, count(*)::int AS rows, count(anomaly)::int AS anomalies,
           min(measured_at) AS first, max(measured_at) AS last
    FROM measurements GROUP BY sensor_type ORDER BY sensor_type`);
  return rows;
}

// The 10 most recently processed rows.
export async function latest() {
  const { rows } = await query('SELECT * FROM measurements ORDER BY processed_at DESC LIMIT 10');
  return rows;
}

// How Postgres runs a history query:
// shows that it reads the (sensor_id, measured_at) index.
export async function explainHistory(sensorId) {
  const { rows } = await query(
    `EXPLAIN ANALYZE
     SELECT * FROM measurements
     WHERE sensor_id = :sensor_id AND measured_at >= now() - interval '1 day'
     ORDER BY measured_at DESC LIMIT 100`,
    { sensor_id: sensorId },
  );
  return rows.map((row) => row['QUERY PLAN']);
}
