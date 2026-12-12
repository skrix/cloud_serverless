import { config } from './config.js';
import { log } from './log.js';
import { nextValue, toMessage } from './sensors.js';
import { send, drain, stats } from './sender.js';

// One timer per sensor. Sends are not awaited: a request may take longer than the interval,
// and waiting would make the real rate depend on network latency.
const timers = config.sensors.map((sensor) => {
  let value;
  return setInterval(() => {
    value = nextValue(sensor.type, value);
    send(toMessage(sensor, value));
  }, sensor.interval_ms);
});

const schedule = config.sensors.map((s) => `${s.id} every ${s.interval_ms} ms`).join(', ');
log(`sending to ${config.ingestUrl}: ${schedule}`);
const totals = setInterval(() => log(`total: sent=${stats.sent} errors=${stats.errors}`), 5000);

async function stop() {
  timers.forEach(clearInterval);
  clearInterval(totals);
  await drain(); // let requests already sent finish, so the totals are final
  log(`done: sent=${stats.sent} errors=${stats.errors}`);
  process.exit(0);
}

if (config.durationSeconds > 0) setTimeout(stop, config.durationSeconds * 1000);
process.on('SIGINT', stop);
process.on('SIGTERM', stop); // docker stop
