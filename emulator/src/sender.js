import { config } from './config.js';
import { log } from './log.js';

const REQUEST_TIMEOUT_MS = 5000;

const stats = { sent: 0, errors: 0 };
const inFlight = new Set();

export const totals = () => `sent=${stats.sent} errors=${stats.errors}`;

// Starts sending one message and returns right away; the response is handled in post().
export function send(message) {
  const request = post(message).finally(() => inFlight.delete(request));
  inFlight.add(request);
}

// Resolves when every request already started has finished.
export async function drain() {
  await Promise.allSettled([...inFlight]);
}

// POSTs one message and logs the response. Never throws: failures are counted as errors.
async function post(message) {
  const label = `${message.sensor_id} ${message.value} ${message.unit}`;
  const started = Date.now();
  try {
    const res = await fetch(config.ingestUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = await res.text();
    const ms = Date.now() - started;
    if (res.ok) {
      stats.sent++;
    } else {
      stats.errors++;
    }
    log(`${label} -> ${res.status} ${ms} ms ${body}`);
  } catch (err) {
    const ms = Date.now() - started;
    stats.errors++;
    log(`${label} -> ERROR ${ms} ms ${err.message}`);
  }
}
