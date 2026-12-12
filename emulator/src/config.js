import { readFileSync } from 'node:fs';
import { TYPES } from './sensors.js';

const MIN_INTERVAL_MS = 20;
const MAX_INTERVAL_MS = 100;

function fail(message) {
  console.error(`config error: ${message}`);
  process.exit(1);
}

export const config = {
  ingestUrl: process.env.INGEST_URL,
  apiKey: process.env.API_KEY,
  durationSeconds: Number(process.env.DURATION_SECONDS ?? 0), // 0 = until Ctrl+C
  sensors: JSON.parse(readFileSync(process.env.SENSORS_FILE ?? new URL('../sensors.json', import.meta.url), 'utf8')),
};

if (!config.ingestUrl || !config.apiKey) fail('INGEST_URL and API_KEY are required');

for (const { id, type, interval_ms: ms } of config.sensors) {
  if (!TYPES[type]) fail(`${id}: unknown type "${type}"`);
  if (!Number.isInteger(ms) || ms < MIN_INTERVAL_MS || ms > MAX_INTERVAL_MS) {
    fail(`${id}: interval_ms must be ${MIN_INTERVAL_MS}..${MAX_INTERVAL_MS}`);
  }
}
