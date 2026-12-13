// Processor: triggered by the queue with a batch of up to 10 messages. Dispatches each message
// by sensor_type and saves the result. A message already saved is skipped (idempotency).
import { query } from '../lib/db.mjs';
import { PROCESSORS } from './sensors.mjs';

// ON CONFLICT DO NOTHING makes saving idempotent: a message delivered twice hits the unique
// (sensor_id, measured_at) and inserts nothing.
const INSERT = `
  INSERT INTO measurements (sensor_id, sensor_type, value, unit, lat, lon, measured_at, delta, anomaly)
  VALUES (:sensor_id, :sensor_type, :value, :unit, :lat, :lon,
          CAST(:measured_at AS timestamptz), :delta, :anomaly)
  ON CONFLICT (sensor_id, measured_at) DO NOTHING`;

export async function handler(event) {
  const batchItemFailures = [];

  for (const record of event.Records) {
    try {
      await processRecord(record);
    } catch (err) {
      console.error(`FAILED ${record.messageId}: ${err.message} ${record.body}`);
      batchItemFailures.push({ itemIdentifier: record.messageId });
    }
  }

  // Only the failed messages return to the queue; the rest are deleted from it.
  return { batchItemFailures };
}

async function processRecord(record) {
  const message = JSON.parse(record.body);
  const result = await processByType(message);
  const row = toRow(message, result);
  const inserted = await save(row);
  logRow(row, inserted);
}

// The dispatcher: runs the processing for the message's sensor type.
async function processByType(message) {
  const processType = PROCESSORS[message.sensor_type];
  if (!processType) throw new Error(`unknown sensor_type "${message.sensor_type}"`);
  return processType(message);
}

// The table row: the message's fields, with value and unit as processing returned them.
function toRow(message, { value, unit, delta, anomaly }) {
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
  };
}

// Returns whether a row was inserted; false means the message was already saved.
async function save(row) {
  const { rowCount } = await query(INSERT, row);
  return rowCount === 1;
}

function logRow(row, inserted) {
  const status = inserted ? 'saved' : 'duplicate, skipped';
  const anomaly = row.anomaly ? ` ANOMALY: ${row.anomaly}` : '';
  console.log(`${status} ${row.sensor_id} ${row.measured_at} ${row.value} ${row.unit}${anomaly}`);
}
