// Per sensor type: unit (UCUM code, ASCII), starting value, max change per measurement, allowed range.
export const TYPES = {
  temperature: { unit: 'Cel', start: 21, step: 0.1, min: -20, max: 45 },
  humidity: { unit: '%', start: 45, step: 0.5, min: 0, max: 100 },
  light: { unit: 'lx', start: 300, step: 10, min: 0, max: 2000 },
};
