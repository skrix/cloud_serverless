import { readFileSync, readdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { TYPES } from './sensors.js';

const MIN_INTERVAL_MS = 20;
const MAX_INTERVAL_MS = 100;
const DEFAULT_DURATION_SECONDS = 30;
const DEFAULT_SENSORS_FILE = 'sensors.json';
const DEFAULT_IMAGES_DIR = 'images';

// The camera's image files: extension -> content type.
export const IMAGE_TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png' };

function fail(message) {
  console.error(`config error: ${message}`);
  process.exit(1);
}

function readSensors(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    fail(`cannot read ${file}: ${err.message}`);
  }
}

// The camera's images: every .jpg, .jpeg and .png in the folder.
function readImages(dir) {
  try {
    return readdirSync(dir)
      .filter((name) => extname(name).toLowerCase() in IMAGE_TYPES)
      .map((name) => join(dir, name));
  } catch {
    return []; // no folder: checked below, if there is a camera
  }
}

const sensorsFile = process.env.SENSORS_FILE || DEFAULT_SENSORS_FILE;
const imagesDir = process.env.IMAGES_DIR || DEFAULT_IMAGES_DIR;
const ingestUrl = process.env.INGEST_URL;

export const config = {
  ingestUrl,
  // Unset: /uploads next to /measurements.
  uploadUrl: process.env.UPLOAD_URL || (ingestUrl && new URL('/uploads', ingestUrl).href),
  apiKey: process.env.API_KEY,
  // Unset or empty: 30 s. 0: until Ctrl+C.
  durationSeconds: Number(process.env.DURATION_SECONDS || DEFAULT_DURATION_SECONDS),
  sensors: readSensors(sensorsFile),
  images: readImages(imagesDir),
};

// Environment

if (!config.ingestUrl || !config.apiKey) {
  fail('INGEST_URL and API_KEY are required');
}
if (!Number.isInteger(config.durationSeconds) || config.durationSeconds < 0) {
  fail('DURATION_SECONDS must be a whole number of seconds, 0 or more');
}

// Sensors

const isKnownType = (type) => type in TYPES;
const isValidInterval = (ms) => Number.isInteger(ms) && ms >= MIN_INTERVAL_MS && ms <= MAX_INTERVAL_MS;

if (!Array.isArray(config.sensors) || config.sensors.length === 0) {
  fail(`${sensorsFile}: expected a non-empty list of sensors`);
}

for (const sensor of config.sensors) {
  if (!isKnownType(sensor.type)) {
    fail(`${sensor.id}: unknown type "${sensor.type}"`);
  }
  if (sensor.type === 'camera') {
    if (config.images.length === 0) fail(`${sensor.id}: no .jpg or .png images in ${imagesDir}/`);
    continue; // its own schedule, no interval_ms
  }
  if (!isValidInterval(sensor.interval_ms)) {
    fail(`${sensor.id}: interval_ms must be ${MIN_INTERVAL_MS}..${MAX_INTERVAL_MS}`);
  }
}
