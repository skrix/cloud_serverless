// Per sensor type: unit (UCUM code, ASCII), first value,
// max change per measurement, allowed range.
export const TYPES = {
  temperature: { unit: 'Cel', start: 21,  step: 0.1, min: -20, max: 45 },
  humidity:    { unit: '%',   start: 45,  step: 0.5, min: 0,   max: 100 },
  light:       { unit: 'lx',  start: 300, step: 10,  min: 0,   max: 2000 },
  // Sends an image every 10-30 s instead of a value: see camera.js.
  // The value is the image size in bytes.
  camera:      { unit: 'By' },
};

const randomBetween = (min, max) => min + Math.random() * (max - min);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round = (value) => Number(value.toFixed(2));

// Random walk: the previous value plus a random change
// of up to ±step, kept within min..max.
// The first measurement is the type's start value.
export function nextValue(type, previous) {
  const { start, step, min, max } = TYPES[type];
  if (previous === undefined) return start;

  const change = randomBetween(-step, step);
  return round(clamp(previous + change, min, max));
}

export function toMessage(sensor, value) {
  return {
    sensor_id: sensor.id,
    sensor_type: sensor.type,
    value,
    unit: TYPES[sensor.type].unit,
    location: sensor.location,
    measured_at: new Date().toISOString(), // ISO 8601, UTC
  };
}
