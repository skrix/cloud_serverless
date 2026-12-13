import { config } from './config.js';
import { log } from './log.js';
import { nextValue, toMessage } from './sensors.js';
import { send, drain, totals } from './sender.js';
import { startCamera, MIN_PERIOD_SECONDS, MAX_PERIOD_SECONDS } from './camera.js';

const TOTALS_EVERY_MS = 5000;

let stopSensors = []; // one stop function per sensor
let totalsTimer;
let stopping = false;

// Starts one sensor. Returns a function that stops it.
function startSensor(sensor) {
  return sensor.type === 'camera' ? startCamera(sensor) : startValueSensor(sensor);
}

// Sends one measurement every interval_ms. Sends are not awaited:
// a slow response must not delay the next measurement.
function startValueSensor(sensor) {
  let value; // previous value of this sensor
  const timer = setInterval(() => {
    value = nextValue(sensor.type, value);
    send(toMessage(sensor, value));
  }, sensor.interval_ms);
  return () => clearInterval(timer);
}

// For the start log line: "light-01 every 100 ms".
function describe(sensor) {
  const period = sensor.type === 'camera'
    ? `${MIN_PERIOD_SECONDS}-${MAX_PERIOD_SECONDS} s`
    : `${sensor.interval_ms} ms`;
  return `${sensor.id} every ${period}`;
}

function start() {
  const schedule = config.sensors.map(describe);
  log(`sending to ${config.ingestUrl}: ${schedule.join(', ')}`);

  stopSensors = config.sensors.map(startSensor);
  totalsTimer = setInterval(() => log(`total: ${totals()}`), TOTALS_EVERY_MS);
}

// Stops sending, waits for requests still in flight,
// logs the final totals.
// Runs once, even if both the timeout and Ctrl+C trigger it.
async function stop() {
  if (stopping) return;
  stopping = true;

  stopSensors.forEach((stopSensor) => stopSensor());
  clearInterval(totalsTimer);
  await drain();
  log(`done: ${totals()}`);
  process.exit(0);
}

start();
if (config.durationSeconds > 0) setTimeout(stop, config.durationSeconds * 1000);
process.on('SIGINT', stop);
process.on('SIGTERM', stop); // docker stop
