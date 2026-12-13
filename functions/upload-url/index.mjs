// Upload URL: POST /uploads { sensor_id, content_type }
// Checks x-api-key and returns a presigned POST for one image.
// The camera uploads the image to S3 itself, then sends
// a measurement with object_key to POST /measurements.
import { readBody, parseJson, reply } from '../lib/http.mjs';
import { hasValidKey } from '../lib/api-key.mjs';
import { validate } from './validate.mjs';
import { createUpload } from './images.mjs';

export async function handler(event) {
  if (!hasValidKey(event.headers)) return reply(401, { error: 'invalid x-api-key' });

  const request = parseJson(readBody(event));
  if (request === undefined) return reply(400, { error: 'body is not valid JSON' });

  const problems = validate(request);
  if (problems.length > 0) return reply(400, { error: 'validation failed', details: problems });

  const upload = await createUpload(request.sensor_id, request.content_type);
  return reply(200, upload);
}
