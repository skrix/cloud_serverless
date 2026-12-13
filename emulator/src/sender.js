import { config } from './config.js';
import { log } from './log.js';

const REQUEST_TIMEOUT_MS = 5000;

// sent: accepted by the receiver (2xx).
// errors: any other status, no response, or a failed photo upload.
const stats = { sent: 0, errors: 0 };
// Sends started but not finished yet; drain() waits for them.
const inFlight = new Set();

export const totals = () => `sent=${stats.sent} errors=${stats.errors}`;

// Starts sending one message and returns right away,
// without waiting for the response.
// The message may be a promise: a camera's is ready after the upload.
export function send(sensor, message) {
  const work = post(sensor, message);
  inFlight.add(work);
  work.finally(() => inFlight.delete(work));
}

// Resolves when every send already started has finished.
export async function drain() {
  await Promise.allSettled(inFlight);
}

// Sends one message, then counts and logs the outcome. Never throws.
async function post(sensor, message) {
  const started = Date.now();
  try {
    const body = await message;
    const { ok, status, text } = await request(body);
    if (ok) {
      stats.sent++;
    } else {
      stats.errors++;
    }
    log(`${sensor.id} ${body.value} ${body.unit} -> ${status} ${elapsedSince(started)} ${text}`);
  } catch (err) {
    stats.errors++;
    log(`${sensor.id} -> ERROR ${elapsedSince(started)} ${err.message}`);
  }
}

// The HTTP call. Throws when there is no response:
// receiver down, network error, timeout.
async function request(body) {
  const res = await fetch(new URL('/measurements', config.apiUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': config.apiKey },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  return { ok: res.ok, status: res.status, text: await res.text() };
}

function elapsedSince(started) {
  return `${Date.now() - started} ms`;
}
