// DynamoDB client for the raw measurements table.
// The document client turns plain objects into items and back.
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const RAW_TABLE = process.env.RAW_TABLE;

// Created once per Lambda instance, reused across invocations.
export const dynamodb = DynamoDBDocumentClient.from(new DynamoDBClient());

// The sort key: measured_at, always with milliseconds.
// Keys sort as text, and 10:00:00.123Z comes before 10:00:00Z
// ('.' < 'Z'): mixed formats would break the time order.
export function toSortKey(time) {
  return new Date(time).toISOString();
}
