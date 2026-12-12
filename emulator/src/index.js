import { config } from './config.js';
import { log } from './log.js';
import { nextValue, toMessage } from './sensors.js';
import { send, drain, stats } from './sender.js';

const TOTALS_EVERY_MS = 5000;

const totals = () => `sent=${stats.sent} errors=${stats.errors}`;

// Sends one measurement every interval_ms. Sends are not awaited: a slow response
// must not delay the next measurement.
function startSensor(sensor) {
  let value;
  return setInterval(() => {
    value = nextValue(sensor.type, value);
    send(toMessage(sensor, value));
  }, sensor.interval_ms);
}

let stopping = false;

// Stops sending, waits for requests still in flight, logs the final totals.
async function stop() {
  if (stopping) return;
  stopping = true;
  sensorTimers.forEach(clearInterval);
  clearInterval(totalsTimer);
  await drain();
  log(`done: ${totals()}`);
  process.exit(0);
}

const schedule = config.sensors.map((s) => `${s.id} every ${s.interval_ms} ms`).join(', ');
log(`sending to ${config.ingestUrl}: ${schedule}`);

const sensorTimers = config.sensors.map(startSensor);
const totalsTimer = setInterval(() => log(`total: ${totals()}`), TOTALS_EVERY_MS);

if (config.durationSeconds > 0) setTimeout(stop, config.durationSeconds * 1000);
process.on('SIGINT', stop);
process.on('SIGTERM', stop); // docker stop
