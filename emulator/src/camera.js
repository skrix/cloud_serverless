// Camera: its reading is a photo. A file must not go through
// the API, the queue or the database, so takePhoto():
//   1. picks one of the sample images in images/,
//   2. asks POST /uploads for a presigned POST,
//   3. uploads the image straight to S3 with it,
// and returns a normal measurement: the image size in bytes,
// plus the object key.
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { config, IMAGE_TYPES } from './config.js';
import { toMessage } from './sensors.js';

export const MIN_PERIOD_SECONDS = 10;
export const MAX_PERIOD_SECONDS = 30;

const REQUEST_TIMEOUT_MS = 10_000;

export async function takePhoto(sensor) {
  const file = config.images[Math.floor(Math.random() * config.images.length)];
  const contentType = IMAGE_TYPES[extname(file).toLowerCase()];
  const image = await readFile(file);

  const upload = await requestUpload(sensor.id, contentType);
  await uploadToS3(upload, new Blob([image], { type: contentType }), basename(file));

  return { ...toMessage(sensor, image.length), object_key: upload.object_key };
}

// Random 10-30 s until the next photo.
export function nextPhotoDelayMs() {
  const range = MAX_PERIOD_SECONDS - MIN_PERIOD_SECONDS;
  return (MIN_PERIOD_SECONDS + Math.random() * range) * 1000;
}

// POST /uploads on the same API as /measurements.
// Returns { url, fields, object_key, expires_in }.
async function requestUpload(sensorId, contentType) {
  const res = await fetch(new URL('/uploads', config.ingestUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey },
    body: JSON.stringify({ sensor_id: sensorId, content_type: contentType }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`POST /uploads -> ${res.status} ${await res.text()}`);
  }
  return res.json();
}

// A form with the signed fields first and the file last.
// S3 answers 204, or an XML error such as EntityTooLarge.
async function uploadToS3({ url, fields }, file, fileName) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) {
    form.append(name, value);
  }
  form.append('file', file, fileName);

  const res = await fetch(url, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    const code = (await res.text()).match(/<Code>(.*?)<\/Code>/)?.[1];
    throw new Error(`upload to S3 -> ${res.status} ${code}`);
  }
}
