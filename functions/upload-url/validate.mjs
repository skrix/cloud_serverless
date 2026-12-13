// Checks an upload request: { sensor_id, content_type }.
import { IMAGE_TYPES } from '../lib/images.mjs';

// Becomes part of the object key: letters, digits and dashes only.
const SENSOR_ID = /^[a-z0-9-]+$/;

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

// Returns the list of problems;
// an empty list means the request is valid.
export function validate(request) {
  if (!isObject(request)) return ['body must be a JSON object'];

  const problems = [];
  if (!SENSOR_ID.test(request.sensor_id ?? '')) {
    problems.push('sensor_id must be lowercase letters, digits and dashes');
  }
  if (!(request.content_type in IMAGE_TYPES)) {
    problems.push(`content_type must be one of: ${Object.keys(IMAGE_TYPES).join(', ')}`);
  }
  return problems;
}
