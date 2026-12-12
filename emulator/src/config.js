import { readFileSync } from 'node:fs';
import { TYPES } from './sensors.js';

const MIN_INTERVAL_MS = 20;
const MAX_INTERVAL_MS = 100;
const DEFAULT_DURATION_SECONDS = 30;

function fail(message) {
  console.error(`config error: ${message}`);
  process.exit(1);
}

export const config = {
  ingestUrl: process.env.INGEST_URL,
  apiKey: process.env.API_KEY,
  // Unset or empty: 30 s. 0: until Ctrl+C.
  durationSeconds: Number(process.env.DURATION_SECONDS || DEFAULT_DURATION_SECONDS),
  sensors: JSON.parse(readFileSync(process.env.SENSORS_FILE ?? new URL('../sensors.json', import.meta.url), 'utf8')),
};

if (!config.ingestUrl || !config.apiKey) fail('INGEST_URL and API_KEY are required');

const isKnownType = (type) => type in TYPES;
const isValidInterval = (ms) => Number.isInteger(ms) && ms >= MIN_INTERVAL_MS && ms <= MAX_INTERVAL_MS;

if (!Number.isInteger(config.durationSeconds) || config.durationSeconds < 0) {
  fail('DURATION_SECONDS must be a whole number of seconds, 0 or more');
}

for (const sensor of config.sensors) {
  if (!isKnownType(sensor.type)) {
    fail(`${sensor.id}: unknown type "${sensor.type}"`);
  }
  if (!isValidInterval(sensor.interval_ms)) {
    fail(`${sensor.id}: interval_ms must be ${MIN_INTERVAL_MS}..${MAX_INTERVAL_MS}`);
  }
}
