// Reads a sensor's raw measurements from DynamoDB.
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { dynamodb, RAW_TABLE, toSortKey } from '../lib/dynamodb.mjs';
import { DEFAULT_LIMIT } from '../lib/history-params.mjs';

// Without from or to the range is open:
// these sort before and after any real time.
const EARLIEST = '0000-01-01T00:00:00.000Z';
const LATEST = '9999-12-31T23:59:59.999Z';

// One partition (the sensor), a range of the sort key (the time).
// A partition's items are kept sorted by the sort key:
// ScanIndexForward false reads them newest first.
export async function findRawHistory(sensorId, { from, to, limit }) {
  const { Items } = await dynamodb.send(new QueryCommand({
    TableName: RAW_TABLE,
    KeyConditionExpression: 'sensor_id = :sensor_id AND measured_at BETWEEN :from AND :to',
    ExpressionAttributeValues: {
      ':sensor_id': sensorId,
      ':from': from ? toSortKey(from) : EARLIEST,
      ':to': to ? toSortKey(to) : LATEST,
    },
    ScanIndexForward: false,
    Limit: Number(limit ?? DEFAULT_LIMIT),
  }));
  return Items;
}
