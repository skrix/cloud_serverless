// Local stand-in for the cloud endpoint:
// checks x-api-key, answers 202 with a message id.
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
  if (req.headers['x-api-key'] !== API_KEY) {
    log(`401 ${req.method} ${req.url} invalid x-api-key`);
    reply(res, 401, { message: 'invalid x-api-key' });
    return;
  }

  const body = await readBody(req);
  const messageId = randomUUID();
  received++;
  log(`202 #${received} id=${messageId} ${body}`);
  reply(res, 202, { message_id: messageId });
}

createServer(handle).listen(PORT, () => log(`mock receiver on http://localhost:${PORT}`));
