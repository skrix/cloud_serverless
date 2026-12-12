// Per sensor type: unit (UCUM code, ASCII), starting value, max change per measurement, allowed range.
export const TYPES = {
  temperature: { unit: 'Cel', start: 21,  step: 0.1, min: -20, max: 45 },
  humidity:    { unit: '%',   start: 45,  step: 0.5, min: 0,   max: 100 },
  light:       { unit: 'lx',  start: 300, step: 10,  min: 0,   max: 2000 },
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const randomBetween = (min, max) => min + Math.random() * (max - min);

// Random walk: previous value plus a random change of up to ±step, kept within the range.
// Without a previous value, starts from the type's starting value.
export function nextValue(type, previous) {
  const spec = TYPES[type];
  if (previous === undefined) return spec.start;
  const value = clamp(previous + randomBetween(-spec.step, spec.step), spec.min, spec.max);
  return Number(value.toFixed(2));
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
