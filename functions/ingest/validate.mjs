import { imageFolder } from '../lib/images.mjs';

export const SENSOR_TYPES = ['temperature', 'humidity', 'light', 'camera'];

// ISO 8601 in UTC, e.g.:
//   2026-12-12T21:07:48Z
//   2026-12-12T21:07:48.134Z
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNonEmptyString = (v) => typeof v === 'string' && v.trim() !== '';
const isBetween = (v, min, max) => Number.isFinite(v) && v >= min && v <= max;
const isSensorType = (v) => SENSOR_TYPES.includes(v);
const isLocation = (v) => isObject(v) && isBetween(v.lat, -90, 90) && isBetween(v.lon, -180, 180);

function isIsoUtc(v) {
  if (typeof v !== 'string' || !ISO_UTC.test(v)) return false;

  const parsed = new Date(v);
  if (Number.isNaN(parsed.getTime())) return false;

  // Date accepts 2026-02-30 and rolls it over to March 2:
  // a real date comes back unchanged.
  return parsed.toISOString().slice(0, 10) === v.slice(0, 10);
}

// Every required field, how it is checked, and what the error says.
const FIELDS = {
  sensor_id:   { check: isNonEmptyString, rule: 'a non-empty string' },
  sensor_type: { check: isSensorType,     rule: `one of: ${SENSOR_TYPES.join(', ')}` },
  value:       { check: Number.isFinite,  rule: 'a number' },
  unit:        { check: isNonEmptyString, rule: 'a non-empty string' },
  location:    { check: isLocation,       rule: '{ lat: -90..90, lon: -180..180 }' },
  measured_at: { check: isIsoUtc,         rule: 'an ISO 8601 UTC time, e.g. 2026-12-12T21:07:48.134Z' },
};

// Returns the list of problems;
// an empty list means the message is valid.
export function validate(message) {
  if (!isObject(message)) return ['body must be a JSON object'];

  const problems = Object.entries(FIELDS)
    .filter(([name, { check }]) => !check(message[name]))
    .map(([name, { rule }]) => `${name} must be ${rule}`);

  if (message.sensor_type === 'camera' && !isOwnImage(message)) {
    problems.push(`object_key must be an image in ${imageFolder('<sensor_id>')}`);
  }
  return problems;
}

// A camera message refers to an image the sensor uploaded:
// only keys in its own folder are accepted.
function isOwnImage({ sensor_id, object_key }) {
  if (typeof sensor_id !== 'string' || typeof object_key !== 'string') return false;
  return object_key.startsWith(imageFolder(sensor_id));
}
