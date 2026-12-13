// Processor: triggered by the queue, up to 10 messages at a time.
// Saves each message raw to DynamoDB,
// then processes it by sensor_type and saves the result to Aurora.
// A message already saved is skipped.
import { PROCESSORS } from './sensors.mjs';
import { toRow, save } from './measurements.mjs';
import { saveRaw } from './raw-measurements.mjs';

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

  // Only the failed messages return to the queue;
  // the rest are deleted from it.
  return { batchItemFailures };
}

async function processRecord(record) {
  const message = JSON.parse(record.body);
  await saveRaw(message); // first: kept even if processing fails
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

function logRow(row, inserted) {
  const status = inserted ? 'saved' : 'duplicate, skipped';
  const anomaly = row.anomaly ? ` ANOMALY: ${row.anomaly}` : '';
  console.log(`${status} ${row.sensor_id} ${row.measured_at} ${row.value} ${row.unit}${anomaly}`);
}
