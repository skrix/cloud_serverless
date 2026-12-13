// What processing does for each sensor type.
// Each function returns what is stored:
// { value, unit, delta, anomaly }:
// delta only for light, anomaly is why the value is unusual or null.
// A camera's value is the image size in bytes (UCUM: By).
import { query } from '../lib/db.mjs';
import { imageSize } from './images.mjs';

const TEMPERATURE_RANGE = { min: -40, max: 60 }; // Cel
const HUMIDITY_RANGE = { min: 0, max: 100 }; // %
// In lx, between two measurements.
// More means a light switched on or off.
const LIGHT_MAX_JUMP = 500;

// Temperature in any of these units (UCUM codes) is stored in Celsius.
const TO_CELSIUS = {
  Cel: (v) => v,
  '[degF]': (v) => ((v - 32) * 5) / 9,
  K: (v) => v - 273.15,
};

export const PROCESSORS = {
  // Unit conversion to Celsius, then a range check.
  async temperature({ value, unit }) {
    const toCelsius = TO_CELSIUS[unit];
    if (!toCelsius) throw unknownUnit('temperature', unit);

    const celsius = round(toCelsius(value));
    return { value: celsius, unit: 'Cel', anomaly: rangeAnomaly(celsius, TEMPERATURE_RANGE, 'Cel') };
  },

  // Range check: relative humidity is a percentage.
  async humidity({ value, unit }) {
    if (unit !== '%') throw unknownUnit('humidity', unit);

    return { value, unit, anomaly: rangeAnomaly(value, HUMIDITY_RANGE, '%') };
  },

  // Deviation from the previous measurement;
  // a sudden jump is an anomaly.
  async light({ sensor_id, value, unit, measured_at }) {
    if (unit !== 'lx') throw unknownUnit('light', unit);

    const previous = await previousValue(sensor_id, measured_at);
    // First measurement
    if (previous === undefined) return { value, unit, anomaly: null };

    const delta = round(value - previous);
    const anomaly = Math.abs(delta) > LIGHT_MAX_JUMP ? `jump of ${delta} lx` : null;
    return { value, unit, delta, anomaly };
  },

  // The image is already in S3: check it is there.
  // The stored size is the value; a different size in the message
  // is an anomaly.
  async camera({ value, unit, object_key }) {
    if (unit !== 'By') throw unknownUnit('camera', unit);

    const size = await imageSize(object_key);
    const anomaly = size !== value ? `sent ${value} By, stored ${size} By` : null;
    return { value: size, unit, anomaly };
  },
};

function rangeAnomaly(value, { min, max }, unit) {
  return value < min || value > max ? `outside ${min}..${max} ${unit}` : null;
}

function unknownUnit(type, unit) {
  return new Error(`unknown ${type} unit "${unit}"`);
}

function round(value) {
  return Number(value.toFixed(2));
}

// The latest earlier measurement of the same sensor.
// Messages can arrive out of order, so "previous" means earlier by
// measured_at, not processed before.
async function previousValue(sensorId, measuredAt) {
  const { rows } = await query(
    `SELECT value FROM measurements
     WHERE sensor_id = :sensor_id AND measured_at < CAST(:measured_at AS timestamptz)
     ORDER BY measured_at DESC LIMIT 1`,
    { sensor_id: sensorId, measured_at: measuredAt },
  );
  return rows[0]?.value;
}
