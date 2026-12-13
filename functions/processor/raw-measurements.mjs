// Saves the message as the sensor sent it, before processing.
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { dynamodb, RAW_TABLE, toSortKey } from '../lib/dynamodb.mjs';

// A message delivered again overwrites its own item:
// idempotent without a check.
export async function saveRaw(message) {
  await dynamodb.send(new PutCommand({
    TableName: RAW_TABLE,
    // As sent, except measured_at always has milliseconds,
    // so the sort key keeps time order.
    Item: { ...message, measured_at: toSortKey(message.measured_at) },
  }));
}
