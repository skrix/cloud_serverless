// Local stand-in for the cloud endpoints:
//   POST /measurements  checks x-api-key, answers 202 with an id
//   POST /uploads       checks x-api-key, answers with an upload
//                       to /s3 on this server
//   POST /s3            stands in for S3: takes the image (up to
//                       1 MB) and drops it, answers 204
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { log } from './log.js';

const PORT = process.env.PORT;
const API_KEY = process.env.API_KEY;

if (!PORT || !API_KEY) {
  console.error('PORT and API_KEY are required');
  process.exit(1);
}

let received = 0;

const MAX_IMAGE_BYTES = 1024 * 1024;

async function readBody(req) {
  let body = '';
  for await (const chunk of req) body += chunk;
  return body;
}

function reply(res, status, data) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
}

async function handle(req, res) {
  // Like S3: no API key, the upload itself is the permission.
  if (req.url === '/s3') return fakeS3(req, res);

  if (req.headers['x-api-key'] !== API_KEY) {
    log(`401 ${req.method} ${req.url} invalid x-api-key`);
    reply(res, 401, { message: 'invalid x-api-key' });
    return;
  }

  const body = await readBody(req);
  if (req.url === '/uploads') return fakeUpload(req, res, JSON.parse(body));
  return fakeIngest(res, body);
}

function fakeIngest(res, body) {
  const messageId = randomUUID();
  received++;
  log(`202 #${received} id=${messageId} ${body}`);
  reply(res, 202, { message_id: messageId });
}

// Same shape as the real presigned POST, pointing at /s3.
function fakeUpload(req, res, { sensor_id, content_type }) {
  const extension = content_type === 'image/png' ? 'png' : 'jpg';
  const objectKey = `camera/${sensor_id}/${randomUUID()}.${extension}`;
  log(`200 upload for ${objectKey}`);
  reply(res, 200, {
    url: `http://${req.headers.host}/s3`,
    fields: { key: objectKey, 'Content-Type': content_type },
    object_key: objectKey,
    expires_in: 300,
  });
}

// Counts the bytes and drops them. The form around the image
// adds a few hundred bytes, close enough for a mock.
async function fakeS3(req, res) {
  let size = 0;
  for await (const chunk of req) size += chunk.length;

  if (size > MAX_IMAGE_BYTES) {
    log(`400 /s3 ${size} B: EntityTooLarge`);
    res.writeHead(400, { 'content-type': 'application/xml' });
    res.end('<Error><Code>EntityTooLarge</Code></Error>');
    return;
  }
  log(`204 /s3 ${size} B`);
  res.writeHead(204);
  res.end();
}

createServer(handle).listen(PORT, () => log(`mock receiver on http://localhost:${PORT}`));
