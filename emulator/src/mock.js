// Local stand-in for the cloud endpoint: checks x-api-key, answers 202 with a message id.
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

createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    if (req.headers['x-api-key'] !== API_KEY) {
      log(`401 ${req.method} ${req.url} invalid x-api-key`);
      res.writeHead(401).end();
      return;
    }
    const id = randomUUID();
    received++;
    log(`202 #${received} id=${id} ${body}`);
    res.writeHead(202, { 'content-type': 'application/json' }).end(JSON.stringify({ message_id: id }));
  });
}).listen(PORT, () => log(`mock receiver on http://localhost:${PORT}`));
