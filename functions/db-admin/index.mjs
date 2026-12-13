// Database admin: Aurora is not reachable from outside AWS
// (no psql), so the schema and checks run here.
// Invoked by Terraform (migrate) or by hand:
//   aws lambda invoke --function-name iot-hub-serverless-db-admin \
//     --payload '{"action":"stats"}' --cli-binary-format raw-in-base64-out out.json
import { applySchema, stats, latest, explainHistory } from './measurements.mjs';

const ACTIONS = {
  migrate: () => applySchema(), // run by Terraform on apply
  stats: () => stats(),
  latest: () => latest(),
  explain: (event) => explainHistory(event.sensor_id ?? 'temperature-01'),
};

export async function handler(event) {
  const run = ACTIONS[event.action];
  if (!run) throw new Error(`unknown action "${event.action}", use one of: ${Object.keys(ACTIONS).join(', ')}`);
  return run(event);
}
