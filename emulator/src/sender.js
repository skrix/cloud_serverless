import { config } from './config.js';
import { log } from './log.js';

const REQUEST_TIMEOUT_MS = 5000;

// sent: accepted by the receiver (2xx). errors: any other status, or no response at all.
const stats = { sent: 0, errors: 0 };
// Requests started but not finished yet; drain() waits for them.
const inFlight = new Set();

export const totals = () => `sent=${stats.sent} errors=${stats.errors}`;

// Starts sending one message and returns right away, without waiting for the response.
export function send(message) {
  const request = post(message);
  inFlight.add(request);
  request.finally(() => inFlight.delete(request));
}

// Resolves when every request already started has finished.
export async function drain() {
  await Promise.allSettled(inFlight);
}

// POSTs one message and logs the response. Never throws: failures are counted as errors.
async function post(message) {
  const label = `${message.sensor_id} ${message.value} ${message.unit}`;
  const started = Date.now();
  const elapsed = () => `${Date.now() - started} ms`;
  try {
    const res = await fetch(config.ingestUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey },
      body: JSON.stringify(message),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = await res.text();
    if (res.ok) {
      stats.sent++;
    } else {
      stats.errors++;
    }
    log(`${label} -> ${res.status} ${elapsed()} ${body}`);
  } catch (err) {
    stats.errors++;
    log(`${label} -> ERROR ${elapsed()} ${err.message}`);
  }
}
