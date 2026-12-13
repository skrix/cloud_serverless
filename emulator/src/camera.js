// Camera: every 10-30 s picks one of the images in images/, then
//   1. asks POST /uploads for a presigned POST,
//   2. uploads the image straight to S3 with it,
//   3. sends a measurement with the object key, like other sensors.
// The image never goes through the API, the queue or the database.
import { readFile } from 'node:fs/promises';
import { basename, extname } from 'node:path';
import { config, IMAGE_TYPES } from './config.js';
import { log } from './log.js';
import { send, track, countError } from './sender.js';
import { TYPES } from './sensors.js';

export const MIN_PERIOD_SECONDS = 10;
export const MAX_PERIOD_SECONDS = 30;

const REQUEST_TIMEOUT_MS = 10_000;

// Takes a photo after a random 10-30 s, again and again.
// Returns a function that stops the camera.
export function startCamera(sensor) {
  let timer;

  function scheduleNextPhoto() {
    timer = setTimeout(() => {
      track(takePhoto(sensor)); // stop() waits for it to finish
      scheduleNextPhoto();
    }, randomPeriodMs());
  }

  scheduleNextPhoto();
  return () => clearTimeout(timer);
}

// One photo: upload the image, then send its measurement.
// Never throws: a failure is logged and counted.
async function takePhoto(sensor) {
  const takenAt = new Date().toISOString();
  const file = randomItem(config.images);
  const contentType = IMAGE_TYPES[extname(file).toLowerCase()];
  const started = Date.now();

  try {
    const image = await readFile(file);
    const upload = await requestUpload(sensor.id, contentType);
    await uploadImage(upload, image, contentType, basename(file));
    log(`${sensor.id} uploaded ${basename(file)} ${image.length} B -> ${upload.object_key} ${elapsedSince(started)}`);

    send(toMessage(sensor, image.length, upload.object_key, takenAt));
  } catch (err) {
    countError();
    log(`${sensor.id} upload FAILED ${elapsedSince(started)}: ${err.message}`);
  }
}

// Step 1. Returns { url, fields, object_key, expires_in }.
async function requestUpload(sensorId, contentType) {
  const res = await fetch(config.uploadUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey },
    body: JSON.stringify({ sensor_id: sensorId, content_type: contentType }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`POST /uploads -> ${res.status} ${await res.text()}`);

  return res.json();
}

// Step 2. A multipart form: the signed fields first, the file last.
// S3 answers 204 No Content.
async function uploadImage({ url, fields }, image, contentType, fileName) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, value);
  form.append('file', new Blob([image], { type: contentType }), fileName);

  const res = await fetch(url, {
    method: 'POST',
    body: form,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`upload -> ${res.status} ${s3ErrorCode(await res.text())}`);
}

// Step 3. The value is the image size in bytes.
function toMessage(sensor, size, objectKey, takenAt) {
  return {
    sensor_id: sensor.id,
    sensor_type: 'camera',
    value: size,
    unit: TYPES.camera.unit,
    location: sensor.location,
    measured_at: takenAt,
    object_key: objectKey,
  };
}

function randomItem(list) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomPeriodMs() {
  const seconds = MIN_PERIOD_SECONDS + Math.random() * (MAX_PERIOD_SECONDS - MIN_PERIOD_SECONDS);
  return seconds * 1000;
}

// S3 errors are XML: <Error><Code>EntityTooLarge</Code>...
function s3ErrorCode(xml) {
  return xml.match(/<Code>(.*?)<\/Code>/)?.[1] ?? xml.slice(0, 200);
}

function elapsedSince(started) {
  return `${Date.now() - started} ms`;
}
