// Raw history: GET /sensors/{sensor_id}/raw-history?from=&to=&limit=
// The sensor's messages as sent, from DynamoDB,
// in a time range, newest first.
import { reply } from '../lib/http.mjs';
import { validate } from '../lib/history-params.mjs';
import { findRawHistory } from './raw-measurements.mjs';

export async function handler(event) {
  const sensorId = event.pathParameters.sensor_id;
  const params = event.queryStringParameters ?? {};

  const problems = validate(params);
  if (problems.length > 0) return reply(400, { error: 'invalid query parameters', details: problems });

  const measurements = await findRawHistory(sensorId, params);
  return reply(200, measurements);
}
