import { config } from './config.js';
import { log } from './log.js';
import { nextValue, toMessage } from './sensors.js';
import { send, drain, totals } from './sender.js';

const TOTALS_EVERY_MS = 5000;

let sensorTimers = [];
let totalsTimer;
let stopping = false;

// Sends one measurement every interval_ms. Sends are not awaited:
// a slow response must not delay the next measurement.
function startSensor(sensor) {
  let value; // previous value of this sensor
  return setInterval(() => {
    value = nextValue(sensor.type, value);
    send(toMessage(sensor, value));
  }, sensor.interval_ms);
}

function start() {
  const schedule = config.sensors.map((sensor) => `${sensor.id} every ${sensor.interval_ms} ms`);
  log(`sending to ${config.ingestUrl}: ${schedule.join(', ')}`);

  sensorTimers = config.sensors.map(startSensor);
  totalsTimer = setInterval(() => log(`total: ${totals()}`), TOTALS_EVERY_MS);
}

// Stops sending, waits for requests still in flight,
// logs the final totals.
// Runs once, even if both the timeout and Ctrl+C trigger it.
async function stop() {
  if (stopping) return;
  stopping = true;

  sensorTimers.forEach(clearInterval);
  clearInterval(totalsTimer);
  await drain();
  log(`done: ${totals()}`);
  process.exit(0);
}

start();
if (config.durationSeconds > 0) setTimeout(stop, config.durationSeconds * 1000);
process.on('SIGINT', stop);
process.on('SIGTERM', stop); // docker stop
