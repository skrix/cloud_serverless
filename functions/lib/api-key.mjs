// The x-api-key check shared by ingest and upload-url.
import { timingSafeEqual } from 'node:crypto';

const { API_KEY } = process.env;

// Constant-time comparison:
// the response time does not reveal how much of the key matched.
export function hasValidKey(headers) {
  const given = Buffer.from(headers?.['x-api-key'] ?? '');
  const expected = Buffer.from(API_KEY);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
